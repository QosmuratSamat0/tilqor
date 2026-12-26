from django.urls import path

from apps.practice.api.views import (
    ProgressView,
    TaskQuestionView,
    TestAttemptView,
    TodayTestView,
)

urlpatterns = [
    path("today/", TodayTestView.as_view(), name="practice-today"),
    path("progress/", ProgressView.as_view(), name="practice-progress"),
    path("<int:test_id>/attempt/", TestAttemptView.as_view(), name="practice-attempt"),
    path("tasks/<int:task_id>/", TaskQuestionView.as_view(), name="practice-task"),
]
