from datetime import date

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from content.models import Book
from content.student_portal import issue_code


class Command(BaseCommand):
    help = 'Emite códigos inéditos para impressão. A saída deve ser mantida privada.'

    def add_arguments(self, parser):
        parser.add_argument('--book', type=int, required=True)
        parser.add_argument('--from', dest='valid_from', type=date.fromisoformat, required=True)
        parser.add_argument('--until', type=date.fromisoformat, required=True)
        parser.add_argument('--quantity', type=int, default=1)

    def handle(self, *args, **options):
        book = Book.objects.filter(pk=options['book'], active=True).first()
        if not book:
            raise CommandError('Livro ativo não encontrado.')
        quantity = options['quantity']
        start, end = options['valid_from'], options['until']
        if not 1 <= quantity <= 1000 or start > end:
            raise CommandError('Informe de 1 a 1000 códigos e datas válidas.')
        with transaction.atomic():
            codes = [issue_code(book, start, end) for _ in range(quantity)]
        for code in codes:
            self.stdout.write(code)
