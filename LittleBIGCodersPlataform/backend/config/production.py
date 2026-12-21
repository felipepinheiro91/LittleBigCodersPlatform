import os

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from .settings import *


def required_env(name):
    value = os.environ.get(name, '').strip()
    if not value:
        raise ImproperlyConfigured(f'Configure a variável {name} em produção.')
    return value


def env_list(name):
    return [value.strip() for value in os.environ.get(name, '').split(',') if value.strip()]


DEBUG = False
SECRET_KEY = required_env('SECRET_KEY')
ALLOWED_HOSTS = env_list('ALLOWED_HOSTS')
if os.environ.get('RENDER_EXTERNAL_HOSTNAME'):
    ALLOWED_HOSTS.append(os.environ['RENDER_EXTERNAL_HOSTNAME'])
if not ALLOWED_HOSTS or '*' in ALLOWED_HOSTS:
    raise ImproperlyConfigured('Configure os hosts exatos em ALLOWED_HOSTS.')

CORS_ALLOWED_ORIGINS = env_list('CORS_ALLOWED_ORIGINS')
CSRF_TRUSTED_ORIGINS = env_list('CSRF_TRUSTED_ORIGINS')
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 3600
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False

DATABASES = {
    'default': dj_database_url.parse(required_env('DATABASE_URL'), conn_max_age=0, ssl_require=True),
}
if DATABASES['default']['ENGINE'] != 'django.db.backends.postgresql':
    raise ImproperlyConfigured('DATABASE_URL deve apontar para PostgreSQL.')
DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = True
DATABASES['default']['OPTIONS']['connect_timeout'] = 10

MIDDLEWARE = list(MIDDLEWARE)
MIDDLEWARE.insert(1, 'whitenoise.middleware.WhiteNoiseMiddleware')
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STORAGES = {
    'staticfiles': {'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage'},
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
}


STUDENT_EMAIL_LOGIN_ENABLED = os.environ.get('STUDENT_EMAIL_LOGIN_ENABLED') == '1'
if STUDENT_EMAIL_LOGIN_ENABLED:
    from urllib.parse import urlsplit

    STUDENT_PORTAL_URL = required_env('STUDENT_PORTAL_URL')
    parsed = urlsplit(STUDENT_PORTAL_URL)
    if parsed.scheme != 'https' or parsed.hostname not in ALLOWED_HOSTS or parsed.path != '/aluno' or parsed.query or parsed.fragment or parsed.username:
        raise ImproperlyConfigured('STUDENT_PORTAL_URL deve ser a URL HTTPS /aluno da plataforma.')
    EMAIL_HOST = required_env('EMAIL_HOST')
    EMAIL_PORT = int(os.environ.get('EMAIL_PORT', '587'))
    EMAIL_HOST_USER = required_env('EMAIL_HOST_USER')
    EMAIL_HOST_PASSWORD = required_env('EMAIL_HOST_PASSWORD')
    DEFAULT_FROM_EMAIL = required_env('DEFAULT_FROM_EMAIL')
    EMAIL_USE_SSL = EMAIL_PORT == 465
    EMAIL_USE_TLS = not EMAIL_USE_SSL
    EMAIL_TIMEOUT = 8
