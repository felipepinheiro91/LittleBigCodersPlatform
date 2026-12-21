from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from content.models import StudentEmailChallenge


class Command(BaseCommand):
    help = 'Remove verificações de e-mail expiradas há mais de um dia.'

    def handle(self, *args, **options):
        boundary = timezone.now() - timedelta(days=1)
        deleted, _ = StudentEmailChallenge.objects.filter(expires_at__lt=boundary).delete()
        self.stdout.write(f'{deleted} verificação(ões) expirada(s) removida(s).')
