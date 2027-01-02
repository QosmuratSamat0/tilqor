from django.contrib.admin.apps import AdminConfig


class TilqorAdminConfig(AdminConfig):
    default_site = "apps.accounts.admin_site.TilqorAdminSite"
