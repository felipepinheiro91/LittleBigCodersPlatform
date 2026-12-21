from datetime import timedelta
from io import StringIO

from django.core.cache import cache
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import School, Student, User
from .models import Book, BookAccess, PrintedBookCode
from .student_portal import code_digest, issue_code


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class StudentPortalTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.today = timezone.localdate()
        self.school = School.objects.create(name='Escola Fictícia', city='Feira de Santana')
        School.objects.create(name='AVULSO')
        self.first = Book.objects.create(title='Livro fictício 1', school_year='4')
        self.second = Book.objects.create(title='Livro fictício 2', school_year='5')
        self.code = issue_code(self.first, self.today, self.today + timedelta(days=30))
        self.second_code = issue_code(self.second, self.today, self.today + timedelta(days=30))

    def post(self, operation, code=None, **kwargs):
        return self.client.post(f'/api/aluno/{operation}/', {'code': code or self.code, **kwargs}, format='json')

    def activate(self, school_id=None, code=None):
        return self.post('ativar', code, email=f'{school_id or code or self.code}@example.test', name='Estudante Fictício', grade='4º ano', school_id=school_id)

    def authenticate(self, tokens):
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + tokens['access'])

    def test_first_login_shows_schools_and_registration_creates_access(self):
        self.assertEqual(self.post('entrar', self.code.lower().replace('-', '')).data, {'next': 'email'})
        response = self.post('identificar', email=f'{self.school.pk}@example.test')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['schools'], [{'id': self.school.pk, 'name': self.school.name,
                                                    'city': self.school.city, 'state': ''}])
        self.assertTrue(response.data['activation_required'])
        self.assertNotIn('access', response.data)
        response = self.activate(self.school.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.authenticate(response.data)
        me = self.client.get('/api/me/')
        student = Student.objects.get(pk=me.data['student_id'])
        self.assertFalse(student.user.has_usable_password())
        self.assertFalse(student.user.is_staff)
        self.assertEqual(student.school, self.school)
        self.assertEqual(student.grade, '4º ano')
        self.assertEqual([book['id'] for book in self.client.get('/api/books/').data], [self.first.pk])
        self.assertIn('no-store', response.headers['Cache-Control'])

    def test_return_and_add_book_use_same_account_even_after_original_validity(self):
        result = self.activate()
        self.assertEqual(result.status_code, 200, result.data)
        self.authenticate(result.data)
        first_id = self.client.get('/api/me/').data['id']
        student = Student.objects.get(user_id=first_id)
        self.assertTrue(student.is_individual_customer)
        self.assertIsNone(student.school_id)
        self.assertEqual(self.post('livros', self.second_code).status_code, 201)
        self.assertTrue(self.post('livros', self.second_code).data['already_linked'])
        self.assertEqual(BookAccess.objects.filter(student=student).count(), 2)
        original = student.book_accesses.get(book=self.first)
        original.valid_from = self.today - timedelta(days=360)
        original.valid_until = self.today - timedelta(days=1)
        original.save()
        self.client.credentials()
        for code in (self.code, self.second_code):
            result = self.post('identificar', code, email=student.portal_email)
            self.assertEqual(result.status_code, 200)
            self.authenticate(result.data)
            self.assertEqual(self.client.get('/api/me/').data['id'], first_id)
        self.assertEqual(Student.objects.count(), 1)
        self.assertEqual(self.client.get(f'/api/books/{self.first.pk}/').data['accessible'], False)
        self.assertEqual(self.client.get(f'/api/books/{self.second.pk}/').data['accessible'], True)

    def test_book_cannot_be_claimed_again_or_attached_by_another_student(self):
        self.assertEqual(self.activate().status_code, 200)
        self.assertEqual(self.activate().status_code, 400)
        second = self.activate(code=self.second_code)
        self.assertEqual(second.status_code, 200, second.data)
        self.authenticate(second.data)
        other = Student.objects.get(pk=self.client.get('/api/me/').data['student_id'])
        self.assertEqual(self.post('livros').status_code, 400)
        self.assertEqual(other.book_accesses.count(), 1)
        self.assertEqual(User.objects.filter(email__isnull=True, role='student').count(), 2)

    def test_denies_invalid_school_expired_unused_and_revoked_code(self):
        self.assertEqual(self.activate(school_id=self.school.pk + 100).status_code, 400)
        self.assertFalse(Student.objects.exists())
        expired = issue_code(self.first, self.today - timedelta(days=2), self.today - timedelta(days=1))
        self.assertEqual(self.post('entrar', expired).status_code, 400)
        self.assertEqual(self.activate().status_code, 200)
        PrintedBookCode.objects.filter(digest=code_digest(self.code)).update(active=False)
        self.assertEqual(self.post('identificar', email='aluno@example.test').status_code, 400)

    def test_requires_session_and_denies_non_students(self):
        self.assertEqual(self.post('livros').status_code, 401)
        staff = User.objects.create_user(username='staff', login='staff', name='Staff', role='admin', is_staff=True)
        self.client.force_authenticate(user=staff)
        self.assertEqual(self.post('livros').status_code, 403)

    def test_issuer_prints_secret_once_and_does_not_store_it(self):
        output = StringIO()
        call_command('issue_book_codes', book=self.first.pk, valid_from=self.today, until=self.today,
                     quantity=2, stdout=output)
        codes = output.getvalue().splitlines()
        self.assertEqual(len(set(codes)), 2)
        for code in codes:
            self.assertTrue(PrintedBookCode.objects.filter(digest=code_digest(code), claimed_at=None).exists())
            self.assertFalse(PrintedBookCode.objects.filter(digest=code).exists())

    def test_existing_email_without_old_code_does_not_issue_tokens_or_claim(self):
        first = self.activate()
        self.assertEqual(first.status_code, 200)
        student = Student.objects.get()
        response = self.post('identificar', self.second_code, email=student.portal_email)
        self.assertEqual(response.data, {'previous_code_required': True})
        self.assertEqual(student.book_accesses.count(), 1)
        self.assertEqual(self.post('identificar', self.second_code, email=student.portal_email,
                                   previous_code=self.second_code).status_code, 400)
        result = self.post('identificar', self.second_code, email=student.portal_email,
                           previous_code=self.code)
        self.assertEqual(result.status_code, 200, result.data)
        self.authenticate(result.data)
        self.assertEqual(self.client.get('/api/me/').data['id'], student.user_id)
        self.assertEqual(student.book_accesses.count(), 2)
        self.assertEqual(self.post('identificar', self.code, email='errado@example.test').status_code, 400)

    def test_first_codes_dont_conflict_with_staff_email(self):
        User.objects.create_user(username='staff', login='staff', name='Staff', role='admin',
                                 email='staff@example.test', is_staff=True)
        result = self.post('ativar', email='staff@example.test', name='Aluno', grade='5º ano', school_id=None)
        self.assertEqual(result.status_code, 200)
        self.authenticate(result.data)
        self.assertEqual(self.client.get('/api/me/').data['role'], 'student')

    def test_grade_must_be_between_first_and_ninth_year(self):
        payload = {'email': 'serie@example.test', 'name': 'Aluno', 'school_id': None}
        for grade in ('0º ano', '10º ano', 'Outro', ''):
            self.assertEqual(self.post('ativar', **payload, grade=grade).status_code, 400)
        self.assertFalse(Student.objects.exists())
        self.assertEqual(self.post('ativar', **payload, grade='9º ano').status_code, 200)
        other = payload | {'email': 'serie2@example.test'}
        self.assertEqual(self.post('ativar', self.second_code, **other, grade='1º ano').status_code, 200)
        self.assertEqual(set(Student.objects.values_list('grade', flat=True)), {'1º ano', '9º ano'})
