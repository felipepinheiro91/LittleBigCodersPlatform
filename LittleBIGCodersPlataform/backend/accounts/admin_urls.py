from django.urls import path
from .admin_book_codes import AdminBookCodesView
from rest_framework.routers import DefaultRouter
from .admin_api import (
    BookAdminViewSet, ChapterAdminViewSet, ClassAdminViewSet, MaterialAdminViewSet,
    QuizAdminViewSet, SchoolAdminViewSet, StudentAdminViewSet, TeacherAdminViewSet,
    SequenceAdminViewSet, ClassBookAccessAdminViewSet, KnowledgeAreaAdminViewSet,
)

router = DefaultRouter()
for prefix, view in [
    ('schools', SchoolAdminViewSet), ('teachers', TeacherAdminViewSet),
    ('students', StudentAdminViewSet), ('classes', ClassAdminViewSet),
    ('books', BookAdminViewSet), ('chapters', ChapterAdminViewSet),
    ('materials', MaterialAdminViewSet), ('quizzes', QuizAdminViewSet),
    ('sequences', SequenceAdminViewSet),
    ('class-book-accesses', ClassBookAccessAdminViewSet),
    ('knowledge-areas', KnowledgeAreaAdminViewSet),
]:
    router.register(prefix, view, basename=f'admin-{prefix}')

urlpatterns = [path('printed-book-codes/', AdminBookCodesView.as_view(), name='admin-printed-book-codes'), *router.urls]
