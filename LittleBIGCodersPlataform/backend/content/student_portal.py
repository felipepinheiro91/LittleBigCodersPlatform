import base64
import hashlib
import re
import secrets

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.cache import add_never_cache_headers
from rest_framework import permissions, serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.db.models import Q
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


class IdentifyInput(CodeInput):
    email = serializers.EmailField(max_length=254)
    previous_code = serializers.CharField(max_length=80, required=False)

    def validate_email(self, value):
        return value.strip().lower()


class ActivationInput(IdentifyInput):
    name = serializers.CharField(label='Nome', max_length=255)
    grade = serializers.ChoiceField(
        label='Série', choices=[f'{year}º ano' for year in range(1, 10)],
        error_messages={'invalid_choice': 'Selecione uma série do 1º ao 9º ano.'},
    )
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


def validate_portal_code(credential):
    if credential.claimed_at:
        if not credential.access_id or not credential.access.active:
            raise ValidationError({'detail': UNAVAILABLE})
    else:
        require_claimable(credential)
    return credential


def matching_student(email):
    matches = list(Student.objects.filter(
        Q(portal_email__iexact=email) | Q(portal_email__isnull=True, user__email__iexact=email),
    ).order_by('pk')[:2])
    if len(matches) > 1:
        raise ValidationError({'detail': 'Não foi possível identificar a conta. Procure o suporte.'})
    return matches[0] if matches else None


def store_email(student, email):
    try:
        with transaction.atomic():
            student.portal_email = email
            student.save(update_fields=['portal_email'])
    except (IntegrityError, DjangoValidationError) as exc:
        raise ValidationError({'detail': 'Não foi possível vincular o e-mail. Confira o endereço ou procure o suporte.'}) from exc


class StudentCodeLoginView(PublicPortalView):
    def post(self, request):
        form = CodeInput(data=request.data)
        form.is_valid(raise_exception=True)
        validate_portal_code(get_code(form.validated_data['code']))
        return Response({'next': 'email'})


class StudentIdentifyView(PublicPortalView):
    @transaction.atomic
    def post(self, request):
        form = IdentifyInput(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        email = values['email']
        credential = validate_portal_code(get_code(values['code'], locked=True))
        existing = matching_student(email)

        if credential.claimed_at:
            student = Student.objects.select_for_update().get(pk=credential.access.student_id)
            if not can_use_student_account(student.user):
                raise ValidationError({'detail': UNAVAILABLE})
            account_email = student.portal_email or student.user.email
            if (account_email and account_email.lower() != email) or (existing and existing.pk != student.pk):
                raise ValidationError({'detail': 'Use o e-mail cadastrado para este código.'})
            if not account_email:
                store_email(student, email)
            return session(student.user)

        if not existing:
            schools = School.objects.exclude(name__iexact='avulso').order_by('name', 'id').values('id', 'name', 'city', 'state')
            return Response({'activation_required': True, 'schools': list(schools)})
        if not values.get('previous_code'):
            return Response({'previous_code_required': True})
        previous = validate_portal_code(get_code(values['previous_code']))
        if (not previous.claimed_at or previous.access.student_id != existing.pk
                or not can_use_student_account(existing.user)):
            raise ValidationError({'detail': 'Informe um código anterior que já pertença a esta conta.'})
        claim(credential, existing)
        return session(existing.user)


class StudentCodeActivateView(PublicPortalView):
    def post(self, request):
        form = ActivationInput(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        try:
            with transaction.atomic():
                return self.create_student(values)
        except (IntegrityError, DjangoValidationError) as exc:
            raise ValidationError({'detail': 'Não foi possível concluir o cadastro. Confira seus dados e tente novamente.'}) from exc

    def create_student(self, values):
        credential = get_code(values['code'], locked=True)
        require_claimable(credential)
        if matching_student(values['email']):
            raise ValidationError({'detail': 'Este e-mail já tem conta. Volte e informe um código anterior para vincular o livro.'})
        school = None
        if values['school_id'] is not None:
            school = School.objects.exclude(name__iexact='avulso').filter(pk=values['school_id']).first()
            if school is None:
                raise ValidationError({'detail': 'Selecione uma escola cadastrada ou Outro.'})
        identifier = f'aluno-{secrets.token_hex(20)}'
        user = User(username=identifier, login=identifier, email=None,
                    name=values['name'], role=User.Role.STUDENT)
        user.set_unusable_password()
        user.save(force_insert=True)
        student = Student.objects.create(user=user, school=school, grade=values['grade'],
                                         portal_email=values['email'], is_individual_customer=school is None)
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
