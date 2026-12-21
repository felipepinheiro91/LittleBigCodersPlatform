from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from content.models import Book, PrintedBookCode
from content.student_portal import code_digest
from .models import User


class AdminBookCodesTests(APITestCase):
    def setUp(self):
        self.url = '/api/admin/printed-book-codes/'
        self.admin = User.objects.create_user(username='issuer', name='Emissor', login='issuer', role='admin')
        self.book = Book.objects.create(title='Livro fictício', school_year='5')
        self.inactive = Book.objects.create(title='Indisponível', school_year='5', active=False)
        today = timezone.localdate()
        self.payload = {'book': self.book.pk, 'quantity': 2, 'valid_from': today.isoformat(),
                        'valid_until': (today + timedelta(days=60)).isoformat()}

    def test_denies_unauthenticated_teachers_and_students(self):
        self.assertEqual(self.client.post(self.url, self.payload, format='json').status_code, 401)
        for role in ('student', 'teacher'):
            user = User(username=role, login=role, role=role)
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(self.url).status_code, 403)
            self.assertEqual(self.client.post(self.url, self.payload, format='json').status_code, 403)
        self.assertFalse(PrintedBookCode.objects.exists())

    def test_admin_issues_one_unique_code_per_copy_for_selected_book(self):
        self.client.force_authenticate(self.admin)
        options = self.client.get(self.url)
        self.assertEqual([book['id'] for book in options.data['books']], [self.book.pk])
        result = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        self.assertIn('no-store', result.headers['Cache-Control'])
        self.assertEqual(result.data['book_id'], self.book.pk)
        codes = result.data['codes']
        self.assertEqual(len(set(codes)), 2)
        self.assertEqual(set(PrintedBookCode.objects.filter(book=self.book).values_list('digest', flat=True)),
                         set(map(code_digest, codes)))
        self.assertNotIn('codes', self.client.get(self.url).data)
        self.client.force_authenticate(None)
        for code in codes:
            self.assertEqual(self.client.post('/api/aluno/entrar/', {'code': code}, format='json').data,
                             {'next': 'email'})

    def test_rejects_inactive_book_reversed_dates_and_oversized_batch(self):
        self.client.force_authenticate(self.admin)
        for overrides in ({'book': self.inactive.pk}, {'quantity': 101},
                          {'valid_until': '2000-01-01'}):
            result = self.client.post(self.url, self.payload | overrides, format='json')
            self.assertEqual(result.status_code, 400, result.data)
        self.assertFalse(PrintedBookCode.objects.exists())
