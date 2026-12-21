from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from content.models import Book
from content.student_portal import PortalView, issue_code

from .admin_api import IsPlatformAdmin


class IssueBookCodesInput(serializers.Serializer):
    book = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=100)
    valid_from = serializers.DateField()
    valid_until = serializers.DateField()

    def validate(self, values):
        if values['valid_until'] < max(values['valid_from'], timezone.localdate()):
            raise ValidationError({'detail': 'A data final deve ser igual ou posterior à data inicial e à data de hoje.'})
        return values


class AdminBookCodesView(PortalView):
    permission_classes = [IsPlatformAdmin]
    throttle_classes = []

    def get(self, request):
        books = Book.objects.filter(active=True).order_by('title', 'edition', 'id')
        return Response({
            'books': list(books.values('id', 'title', 'school_year', 'edition')),
            'today': timezone.localdate(),
        })

    @transaction.atomic
    def post(self, request):
        form = IssueBookCodesInput(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        book = Book.objects.select_for_update().filter(pk=values['book'], active=True).first()
        if not book:
            raise ValidationError({'detail': 'Selecione um livro ativo.'})
        codes = [issue_code(book, values['valid_from'], values['valid_until'])
                 for _ in range(values['quantity'])]
        return Response({'book_id': book.pk, 'title': book.title, 'codes': codes}, status=201)
