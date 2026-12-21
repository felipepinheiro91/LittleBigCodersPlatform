from django.contrib import admin

from .models import Book, BookAccess, Chapter, Material, KnowledgeArea, DidacticSequence, PrintedBookCode

for model in [Book, BookAccess, Chapter, Material, KnowledgeArea, DidacticSequence]:
    admin.site.register(model)


@admin.register(PrintedBookCode)
class PrintedBookCodeAdmin(admin.ModelAdmin):
    list_display = ('id', 'book', 'valid_from', 'valid_until', 'claimed_at', 'active')
    list_filter = ('active', 'book')
    fields = ('book', 'valid_from', 'valid_until', 'claimed_at', 'access', 'active')
    readonly_fields = ('book', 'valid_from', 'valid_until', 'claimed_at', 'access')

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
