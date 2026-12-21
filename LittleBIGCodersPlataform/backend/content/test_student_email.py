from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import Student, User
from .models import Book, StudentEmailChallenge
from .student_portal import issue_code


@override_settings(STUDENT_EMAIL_LOGIN_ENABLED=True, STUDENT_PORTAL_URL='https://platform.example.test/aluno',
                   EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class StudentEmailTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.email = 'aluno@example.test'
        today = timezone.localdate()
        self.book = Book.objects.create(title='Livro de teste', school_year='5')
        self.code = issue_code(self.book, today, today + timedelta(days=30))

    def post(self, operation, **values):
        return self.client.post(f'/api/aluno/email/{operation}/', values, format='json')

    def email_token(self, email=None):
        result = self.post('enviar', email=email or self.email, code=self.code)
        self.assertEqual(result.status_code, 202, result.data)
        return parse_qs(urlsplit(mail.outbox[-1].body.splitlines()[0].split()[-1]).fragment)['confirmar'][0]

    def data(self, ticket, code=None):
        return dict(token=ticket, name='Aluno Fictício', grade='5º ano', school_id=None)

    def test_new_verified_email_creates_student_with_book_once(self):
        raw = self.email_token('ALUNO@EXAMPLE.TEST')
        first = self.post('confirmar', token=raw)
        self.assertEqual(first.status_code, 200)
        self.assertTrue(first.data['activation_required'])
        self.assertNotIn('access', first.data)
        self.assertEqual(self.post('confirmar', token=raw).status_code, 400)
        ticket = first.data['registration_token']
        self.assertEqual(self.post('cadastrar', **self.data(raw)).status_code, 400)
        result = self.post('cadastrar', **self.data(ticket))
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(self.post('cadastrar', **self.data(ticket)).status_code, 400)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + result.data['access'])
        self.assertEqual(self.client.get('/api/me/').data['email'], self.email)
        self.assertEqual([book['id'] for book in self.client.get('/api/books/').data], [self.book.pk])
        self.assertEqual(Student.objects.count(), 1)

    def test_known_email_goes_to_same_account_and_can_attach_new_book(self):
        user = User.objects.create_user(username='returning', name='Existente', login='test-email',
                                        role='student', email='Aluno@example.test')
        student = Student.objects.create(user=user, is_individual_customer=True)
        raw = self.email_token()
        response = self.post('confirmar', token=raw)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('activation_required', response.data)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['access'])
        self.assertEqual(self.client.get('/api/me/').data['id'], user.pk)
        self.assertEqual(student.book_accesses.get().book, self.book)
        self.assertEqual(self.client.post('/api/aluno/livros/', {'code': self.code}, format='json').status_code, 200)
        self.assertEqual(student.book_accesses.count(), 1)

    def test_code_only_account_can_migrate_by_confirming_email_and_previous_code(self):
        with override_settings(STUDENT_EMAIL_LOGIN_ENABLED=False):
            details = self.data('not-used') | {'code': self.code}
            del details['token']
            self.assertEqual(self.client.post('/api/aluno/ativar/', details, format='json').status_code, 200)
        original = User.objects.get(role='student')
        ticket = self.post('confirmar', token=self.email_token()).data['registration_token']
        result = self.post('cadastrar', **self.data(ticket))
        self.assertEqual(result.status_code, 200)
        original.refresh_from_db()
        self.assertEqual(original.email, self.email)
        self.assertEqual(User.objects.count(), 1)

    def test_expired_token_resend_and_role_isolation(self):
        User.objects.create_user(username='teacher', login='teacher', role='teacher',
                                 is_staff=True, email=self.email, name='Docente')
        raw = self.email_token()
        self.assertEqual(self.post('enviar', email=self.email, code=self.code).status_code, 202)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.post('confirmar', token=raw).status_code, 400)
        raw = self.email_token('fresh@example.test')
        StudentEmailChallenge.objects.filter(email='fresh@example.test').update(expires_at=timezone.now())
        self.assertEqual(self.post('confirmar', token=raw).status_code, 400)
        self.assertEqual(self.client.post('/api/aluno/entrar/', {'code': self.code}, format='json').status_code, 404)

    def test_code_is_checked_before_email_and_never_transferred_to_wrong_account(self):
        checked = self.post('codigo', code=self.code)
        self.assertEqual(checked.status_code, 200)
        self.assertEqual(self.post('enviar', email=self.email, code='invalid').status_code, 400)
        self.assertEqual(len(mail.outbox), 0)
        # A valid mailbox link alone does not let another student use a claimed code.
        first = self.post('confirmar', token=self.email_token())
        self.assertEqual(self.post('cadastrar', **self.data(first.data['registration_token'])).status_code, 200)
        other = User.objects.create_user(username='other', name='Outro', login='outro',
                                         role='student', email='outro@example.test')
        Student.objects.create(user=other, is_individual_customer=True)
        denied = self.post('confirmar', token=self.email_token('outro@example.test'))
        self.assertEqual(denied.status_code, 400)
        self.assertFalse(other.student_profile.book_accesses.exists())
