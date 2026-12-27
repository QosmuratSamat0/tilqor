from rest_framework import serializers

from apps.practice.domain import OPTIONS_COUNT, KindValue
from common.choices import Domain


class TestQuestionSerializer(serializers.Serializer):
    """A question as shown before answering; the correct option is not exposed."""

    kind = serializers.ChoiceField(choices=KindValue.ALL, read_only=True)
    domain = serializers.ChoiceField(choices=Domain.choices, read_only=True)
    prompt = serializers.CharField(read_only=True)
    hint = serializers.CharField(read_only=True, allow_blank=True)
    options = serializers.ListField(child=serializers.CharField(), read_only=True)


class TestAnswerResultSerializer(serializers.Serializer):
    chosen = serializers.IntegerField(read_only=True, allow_null=True)
    correct = serializers.IntegerField(read_only=True)
    is_correct = serializers.BooleanField(read_only=True)
    is_verified = serializers.BooleanField(
        read_only=True, help_text="False while the Kazakh variant is still awaiting review."
    )
    term_id = serializers.IntegerField(read_only=True)


class TestResultSerializer(serializers.Serializer):
    score = serializers.IntegerField(read_only=True)
    total = serializers.IntegerField(read_only=True)
    answers = TestAnswerResultSerializer(many=True, read_only=True)


class DailyTestSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True, allow_null=True)
    date = serializers.DateField(read_only=True)
    questions = TestQuestionSerializer(many=True, read_only=True)
    result = TestResultSerializer(read_only=True, allow_null=True)


class TaskAnswerInputSerializer(serializers.Serializer):
    answer = serializers.CharField(
        allow_null=True, help_text="Text of the chosen option; null means \"don't know\"."
    )


class TaskAnswerResultSerializer(serializers.Serializer):
    is_correct = serializers.BooleanField(read_only=True)
    correct_text = serializers.CharField(read_only=True)
    is_verified = serializers.BooleanField(read_only=True)


class PracticeProgressSerializer(serializers.Serializer):
    level = serializers.IntegerField(read_only=True)
    points = serializers.IntegerField(
        read_only=True, help_text="All points, one per correct answer."
    )
    level_points = serializers.IntegerField(
        read_only=True, help_text="Points collected inside the current level."
    )
    level_size = serializers.IntegerField(
        read_only=True, help_text="Points needed to finish the current level."
    )


class TestAttemptInputSerializer(serializers.Serializer):
    answers = serializers.ListField(
        child=serializers.IntegerField(
            min_value=0, max_value=OPTIONS_COUNT - 1, allow_null=True
        ),
        help_text="Chosen option index per question, in order; null means \"don't know\".",
    )
