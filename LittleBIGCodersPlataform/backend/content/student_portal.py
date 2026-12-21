import base64
import hashlib
import re
import secrets

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.cache import add_never_cache_headers
from rest_framework import permissions, serializers
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import School, Student, User

from .models import BookAccess, PrintedBookCode


UNAVAILABLE = 'Código indisponível. Confira o que está impresso no livro.'


class BookCodeThrottle(SimpleRateThrottle):
    rate = '120/min'
    scope = 'printed_book_code'

    def get_cache_key(self, request, view):
        # Do not trust a forwarded address outside a verified reverse proxy configuration.
        return self.cache_format % {'scope': self.scope, 'ident': request.META.get('REMOTE_ADDR', 'unknown')}


def code_digest(code):
    normalized = code.replace('-', '').replace(' ', '').upper()
    if not re.fullmatch(r'[A-Z2-7]{26}', normalized, flags=re.ASCII):
        raise ValidationError({'detail': UNAVAILABLE})
    return hashlib.sha256(normalized.encode('ascii')).hexdigest()


def issue_code(book, valid_from, valid_until):
    raw = base64.b32encode(secrets.token_bytes(16)).decode('ascii').rstrip('=')
    code = '-'.join(raw[i:i + 5] for i in range(0, len(raw), 5))
    PrintedBookCode.objects.create(digest=code_digest(code), book=book,
                                   valid_from=valid_from, valid_until=valid_until)
    return code


class CodeInput(serializers.Serializer):
    code = serializers.CharField(max_length=80)


class ActivationInput(CodeInput):
    name = serializers.CharField(label='Nome', max_length=255)
    grade = serializers.CharField(label='Série', max_length=30)
    school_id = serializers.IntegerField(label='Escola', min_value=1, allow_null=True)


def get_code(raw, *, locked=False):
    qs = PrintedBookCode.objects.filter(digest=code_digest(raw), active=True)
    if locked:
        qs = qs.select_for_update()
    credential = qs.first()
    if credential is None:
        raise ValidationError({'detail': UNAVAILABLE})
    return credential


def require_claimable(credential):
    today = timezone.localdate()
    if (credential.claimed_at or not credential.valid_from <= today <= credential.valid_until
            or not credential.book.active):
        raise ValidationError({'detail': UNAVAILABLE})


def can_use_student_account(user):
    return user.role == User.Role.STUDENT and user.is_active and not user.is_staff and not user.is_superuser


def session(user):
    # Use the same token flow as the platform, but never issue staff tokens here.
    if not can_use_student_account(user):
        raise ValidationError({'detail': UNAVAILABLE})
    token = RefreshToken.for_user(user)
    return Response({'refresh': str(token), 'access': str(token.access_token)})


def claim(credential, student):
    access = BookAccess.objects.create(
        student=student, book=credential.book, login_code=f'internal-{secrets.token_hex(24)}',
        valid_from=credential.valid_from, valid_until=credential.valid_until,
    )
    credential.access = access
    credential.claimed_at = timezone.now()
    credential.save(update_fields=['access', 'claimed_at'])
    return access


class PortalView(APIView):
    throttle_classes = [BookCodeThrottle]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        add_never_cache_headers(response)
        return response


class PublicPortalView(PortalView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]


class StudentCodeLoginView(PublicPortalView):
    def post(self, request):
        if getattr(settings, 'STUDENT_EMAIL_LOGIN_ENABLED', False):
            raise NotFound()
        form = CodeInput(data=request.data)
        form.is_valid(raise_exception=True)
        credential = get_code(form.validated_data['code'])
        if credential.claimed_at:
            # A previously claimed code may authenticate after the book expires.
            # Actual content access continues to obey BookAccess dates and status.
            if not credential.access_id or not credential.access.active:
                raise ValidationError({'detail': UNAVAILABLE})
            return session(credential.access.student.user)
        require_claimable(credential)
        schools = School.objects.exclude(name__iexact='avulso').order_by('name', 'id').values('id', 'name', 'city', 'state')
        return Response({'activation_required': True, 'schools': list(schools)})


class StudentCodeActivateView(PublicPortalView):
    @transaction.atomic
    def post(self, request):
        if getattr(settings, 'STUDENT_EMAIL_LOGIN_ENABLED', False):
            raise NotFound()
        form = ActivationInput(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        credential = get_code(values['code'], locked=True)
        require_claimable(credential)
        school_id = values['school_id']
        school = None
        if school_id is not None:
            school = School.objects.exclude(name__iexact='avulso').filter(pk=school_id).first()
            if school is None:
                raise ValidationError({'detail': 'Selecione uma escola cadastrada ou Outro.'})
        identifier = f'aluno-{secrets.token_hex(20)}'
        user = User(username=identifier, login=identifier, email=None,
                    name=values['name'], role=User.Role.STUDENT)
        user.set_unusable_password()
        user.save(force_insert=True)
        try:
            student = Student.objects.create(user=user, school=school, grade=values['grade'],
                                             is_individual_customer=school is None)
        except DjangoValidationError as exc:
            raise ValidationError({'detail': 'Confira os dados do aluno.'}) from exc
        claim(credential, student)
        return session(user)


class StudentAddBookView(PortalView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        user = request.user
        if not can_use_student_account(user) or not hasattr(user, 'student_profile'):
            raise PermissionDenied('Disponível somente para alunos.')
        form = CodeInput(data=request.data)
        form.is_valid(raise_exception=True)
        credential = get_code(form.validated_data['code'], locked=True)
        student = user.student_profile
        if credential.claimed_at:
            if not credential.access_id or credential.access.student_id != student.pk:
                raise ValidationError({'detail': UNAVAILABLE})
            return Response({'title': credential.book.title, 'already_linked': True})
        require_claimable(credential)
        claim(credential, student)
        return Response({'title': credential.book.title, 'already_linked': False}, status=201)
