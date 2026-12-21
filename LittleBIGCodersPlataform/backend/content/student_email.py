import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from accounts.models import School, Student, User

from .models import PrintedBookCode, StudentEmailChallenge
from .student_portal import (CodeInput, PublicPortalView, can_use_student_account,
                             claim, get_code, require_claimable, session)


def email_mode():
    return getattr(settings, 'STUDENT_EMAIL_LOGIN_ENABLED', False)


def require_email_mode():
    if not email_mode():
        raise NotFound()


def digest(raw):
    return hashlib.sha256(raw.encode('utf-8')).hexdigest()


def issue_token(challenge, purpose, now, minutes):
    raw = secrets.token_urlsafe(32)
    challenge.purpose = purpose
    challenge.digest = digest(raw)
    challenge.expires_at = now + timedelta(minutes=minutes)
    challenge.save(update_fields=['purpose', 'digest', 'expires_at', 'last_sent_at', 'book_code'])
    return raw


def validate_token(raw, purpose):
    challenge = StudentEmailChallenge.objects.select_for_update().filter(
        digest=digest(raw), purpose=purpose, expires_at__gt=timezone.now(),
    ).first()
    if not challenge:
        raise ValidationError({'detail': 'O link expirou ou já foi usado. Peça um novo link de acesso.'})
    return challenge


def clear_token(challenge):
    challenge.digest = None
    challenge.save(update_fields=['digest'])


def users_for(email):
    return list(User.objects.filter(email__iexact=email).order_by('id')[:2])


class EmailInput(CodeInput):
    email = serializers.EmailField(max_length=254)

    def validate_email(self, value):
        return value.strip().lower()


class TokenInput(serializers.Serializer):
    token = serializers.CharField(max_length=96)


class EmailRegistrationInput(TokenInput):
    name = serializers.CharField(max_length=255)
    grade = serializers.CharField(max_length=30)
    school_id = serializers.IntegerField(min_value=1, allow_null=True)


def validate_book_code(credential):
    if credential.claimed_at:
        if not credential.access_id or not credential.access.active:
            raise ValidationError({'detail': 'Código indisponível.'})
    else:
        require_claimable(credential)
    return credential


def challenge_code(challenge):
    credential = PrintedBookCode.objects.select_for_update().filter(pk=challenge.book_code_id, active=True).first()
    if not credential:
        raise ValidationError({'detail': 'Código indisponível.'})
    return validate_book_code(credential)


class StudentEmailCheckCodeView(PublicPortalView):
    def post(self, request):
        require_email_mode()
        form = CodeInput(data=request.data)
        form.is_valid(raise_exception=True)
        validate_book_code(get_code(form.validated_data['code']))
        return Response({'next': 'email'})


class StudentPortalModeView(PublicPortalView):
    throttle_classes = []

    def get(self, request):
        return Response({'mode': 'email' if email_mode() else 'code'})


class StudentEmailRequestView(PublicPortalView):
    def post(self, request):
        require_email_mode()
        form = EmailInput(data=request.data)
        form.is_valid(raise_exception=True)
        email = form.validated_data['email']
        credential = validate_book_code(get_code(form.validated_data['code']))
        now = timezone.now()
        response = {'detail': 'Confira seu e-mail para continuar. Se não achar o link, veja a caixa de spam.'}
        with transaction.atomic():
            challenge, _ = StudentEmailChallenge.objects.select_for_update().get_or_create(
                email=email, defaults={'purpose': 'login', 'expires_at': now},
            )
            if challenge.last_sent_at and now < challenge.last_sent_at + timedelta(seconds=90):
                return Response(response, status=202)
            challenge.last_sent_at = now
            challenge.book_code = credential
            raw = issue_token(challenge, 'login', now, 15)
        try:
            link = f'{settings.STUDENT_PORTAL_URL.rstrip("/")}#confirmar={raw}'
            sent = send_mail(
                'Seu link de acesso ao Little BIG Coders',
                f'Abra este link para entrar ou fazer seu cadastro: {link}\n\n'
                'Ele vale por 15 minutos e só pode ser usado uma vez. '
                'Se você não pediu o link, ignore esta mensagem. Não compartilhe o link.',
                settings.DEFAULT_FROM_EMAIL, [email],
            )
            if sent != 1:
                raise RuntimeError('mail not accepted')
        except Exception:
            # Remove only this issuance so another request can retry safely.
            StudentEmailChallenge.objects.filter(pk=challenge.pk, digest=digest(raw)).update(
                digest=None, last_sent_at=None,
            )
            return Response({'detail': 'Não foi possível enviar o link agora. Tente novamente mais tarde.'}, status=503)
        return Response(response, status=202)


class StudentEmailConfirmView(PublicPortalView):
    @transaction.atomic
    def post(self, request):
        require_email_mode()
        form = TokenInput(data=request.data)
        form.is_valid(raise_exception=True)
        challenge = validate_token(form.validated_data['token'], 'login')
        credential = challenge_code(challenge)
        matches = users_for(challenge.email)
        if matches:
            clear_token(challenge)
            if len(matches) != 1 or not can_use_student_account(matches[0]) or not hasattr(matches[0], 'student_profile'):
                return Response({'detail': 'Esse e-mail não está disponível no portal do aluno. Procure o suporte da plataforma.'}, status=400)
            student = matches[0].student_profile
            if credential.claimed_at and credential.access.student_id != student.pk:
                return Response({'detail': 'Esse código já está vinculado a outra conta.'}, status=400)
            if not credential.claimed_at:
                claim(credential, student)
            return session(matches[0])
        ticket = issue_token(challenge, 'register', timezone.now(), 20)
        schools = School.objects.exclude(name__iexact='avulso').order_by('name', 'id').values('id', 'name', 'city', 'state')
        return Response({'activation_required': True, 'registration_token': ticket, 'schools': list(schools)})


class StudentEmailRegisterView(PublicPortalView):
    @transaction.atomic
    def post(self, request):
        require_email_mode()
        form = EmailRegistrationInput(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        challenge = validate_token(values['token'], 'register')
        if users_for(challenge.email):
            raise ValidationError({'detail': 'Já existe uma conta para este e-mail. Peça um novo link para entrar.'})
        credential = challenge_code(challenge)
        if credential.claimed_at:
            # Migrate a code-only account, preserving its original student data.
            # Never transfer a book or merge accounts based on an unverified email.
            if not credential.access_id or not credential.access.active:
                raise ValidationError({'detail': 'Código indisponível.'})
            student = credential.access.student
            user = User.objects.select_for_update().get(pk=student.user_id)
            if user.email or not can_use_student_account(user):
                raise ValidationError({'detail': 'Este código já pertence a uma conta. Entre com o e-mail usado nela.'})
            user.email = challenge.email
            user.save(update_fields=['email'])
        else:
            require_claimable(credential)
            school = None
            if values['school_id'] is not None:
                school = School.objects.exclude(name__iexact='avulso').filter(pk=values['school_id']).first()
                if school is None:
                    raise ValidationError({'detail': 'Selecione uma escola cadastrada ou Outro.'})
            identifier = f'aluno-{secrets.token_hex(20)}'
            user = User(username=identifier, login=identifier, email=challenge.email,
                        name=values['name'], role=User.Role.STUDENT)
            user.set_unusable_password()
            user.save(force_insert=True)
            student = Student.objects.create(user=user, school=school, grade=values['grade'],
                                             is_individual_customer=school is None)
            claim(credential, student)
        clear_token(challenge)
        return session(user)
