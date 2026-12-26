from django.contrib import admin

from apps.practice.models import DailyTest, TestAttempt


class ReadOnlyAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(DailyTest)
class DailyTestAdmin(ReadOnlyAdmin):
    list_display = ("id", "date", "created_at")


@admin.register(TestAttempt)
class TestAttemptAdmin(ReadOnlyAdmin):
    list_display = ("id", "test", "user", "score", "created_at")
