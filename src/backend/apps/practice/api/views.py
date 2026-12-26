from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.practice.api.serializers import (
    DailyTestSerializer,
    PracticeProgressSerializer,
    TaskAnswerInputSerializer,
    TaskAnswerResultSerializer,
    TestAttemptInputSerializer,
    TestQuestionSerializer,
    TestResultSerializer,
)
from apps.practice.errors import PracticeError
from apps.practice.selectors import user_progress
from apps.practice.services import (
    check_task_answer,
    get_task_question,
    get_today_test,
    submit_attempt,
)
from common.serializers import DetailErrorSerializer, FieldErrorsSerializer


class TodayTestView(APIView):
    @extend_schema(
        tags=["practice"],
        operation_id="practice_today_retrieve",
        responses={200: DailyTestSerializer, 403: DetailErrorSerializer},
    )
    def get(self, request):
        return Response(DailyTestSerializer(get_today_test(user=request.user)).data)


class ProgressView(APIView):
    @extend_schema(
        tags=["practice"],
        operation_id="practice_progress_retrieve",
        responses={200: PracticeProgressSerializer, 403: DetailErrorSerializer},
    )
    def get(self, request):
        return Response(PracticeProgressSerializer(user_progress(request.user)).data)


class TestAttemptView(APIView):
    @extend_schema(
        tags=["practice"],
        operation_id="practice_attempt_create",
        request=TestAttemptInputSerializer,
        responses={
            201: TestResultSerializer,
            400: FieldErrorsSerializer,
            403: DetailErrorSerializer,
            404: DetailErrorSerializer,
            409: DetailErrorSerializer,
        },
    )
    def post(self, request, test_id: int):
        serializer = TestAttemptInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = submit_attempt(
                user=request.user,
                test_id=test_id,
                answers=serializer.validated_data["answers"],
            )
        except PracticeError as exc:
            return Response(exc.as_dict(), status=exc.status_code)
        return Response(TestResultSerializer(result).data, status=status.HTTP_201_CREATED)


class TaskQuestionView(APIView):
    @extend_schema(
        tags=["practice"],
        operation_id="practice_task_question_retrieve",
        responses={
            200: TestQuestionSerializer,
            403: DetailErrorSerializer,
            404: DetailErrorSerializer,
        },
    )
    def get(self, request, task_id: int):
        try:
            question = get_task_question(task_id=task_id)
        except PracticeError as exc:
            return Response(exc.as_dict(), status=exc.status_code)
        return Response(TestQuestionSerializer(question).data)

    @extend_schema(
        tags=["practice"],
        operation_id="practice_task_answer_check",
        request=TaskAnswerInputSerializer,
        responses={
            200: TaskAnswerResultSerializer,
            400: FieldErrorsSerializer,
            403: DetailErrorSerializer,
            404: DetailErrorSerializer,
        },
    )
    def post(self, request, task_id: int):
        serializer = TaskAnswerInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = check_task_answer(
                task_id=task_id, answer=serializer.validated_data["answer"]
            )
        except PracticeError as exc:
            return Response(exc.as_dict(), status=exc.status_code)
        return Response(TaskAnswerResultSerializer(result).data)
