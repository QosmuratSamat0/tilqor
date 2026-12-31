from django.contrib.auth import authenticate, login, logout
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import ErrorDetail, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.api.serializers import (
    CurrentUserSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
)
from apps.accounts.password_reset import (
    InvalidResetLink,
    request_password_reset,
    reset_password,
)
from apps.accounts.services import accept_publication_terms, register_user
from apps.core.rate_limits import clear, client_ip, consume, refund
from common.csrf import CsrfProtectedMixin
from common.serializers import (
    AnyErrorSerializer,
    DetailErrorSerializer,
    FieldErrorsSerializer,
)


def login_limit(request, username: str) -> tuple[str, str]:
    # The case of a username must not give extra attempts.
    return ("login", f"{client_ip(request)}|{username.casefold()}")


@method_decorator(ensure_csrf_cookie, name="get")
class CsrfView(APIView):
    """Sets the CSRF cookie that the frontend sends back on state-changing requests."""

    permission_classes = [AllowAny]

    @extend_schema(tags=["auth"], responses={204: None})
    def get(self, request):
        return Response(status=status.HTTP_204_NO_CONTENT)


class RegisterView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["auth"],
        request=RegisterSerializer,
        responses={
            201: CurrentUserSerializer,
            400: FieldErrorsSerializer,
            429: DetailErrorSerializer,
        },
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Only valid data is counted, so typing mistakes do not use up a classroom's limit.
        consume(("register", client_ip(request)))
        user = register_user(**serializer.validated_data)
        login(request, user)
        return Response(CurrentUserSerializer(user).data, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["auth"],
        request=LoginSerializer,
        responses={
            200: CurrentUserSerializer,
            400: AnyErrorSerializer,
            429: DetailErrorSerializer,
        },
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        limits = (
            login_limit(request, serializer.validated_data["username"]),
            ("login_ip", client_ip(request)),
        )
        # Counted before the password check, so parallel requests cannot exceed the limit.
        consume(*limits)
        user = authenticate(request, **serializer.validated_data)
        if user is None:
            return Response(
                {"detail": "Invalid username or password."}, status=status.HTTP_400_BAD_REQUEST
            )
        refund(*limits)
        login(request, user)
        return Response(CurrentUserSerializer(user).data)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        request=None,
        responses={204: None, 403: DetailErrorSerializer},
    )
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetRequestView(CsrfProtectedMixin, APIView):
    """Sends a reset link. The answer is the same for a registered and an unknown email."""

    permission_classes = [AllowAny]

    @extend_schema(
        tags=["auth"],
        request=PasswordResetRequestSerializer,
        responses={
            204: None,
            400: FieldErrorsSerializer,
            403: DetailErrorSerializer,
            429: DetailErrorSerializer,
        },
    )
    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        # `upper` as in the database search: "ı" and "i" find the same account there.
        email_key = email.upper().casefold()
        consume(("password_reset", email_key), ("password_reset_ip", client_ip(request)))
        request_password_reset(email=email)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetConfirmView(CsrfProtectedMixin, APIView):
    """Sets a new password with the uid and token from the emailed link."""

    permission_classes = [AllowAny]

    @extend_schema(
        tags=["auth"],
        request=PasswordResetConfirmSerializer,
        responses={
            204: None,
            400: AnyErrorSerializer,
            403: DetailErrorSerializer,
        },
    )
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = reset_password(**serializer.validated_data)
        except InvalidResetLink as error:
            return Response(error.as_dict(), status=error.status_code)
        except DjangoValidationError as error:
            details = [
                ErrorDetail(message, code=item.code)
                for item in error.error_list
                for message in item.messages
            ]
            raise ValidationError({"password": details}) from error
        # Failed attempts with the forgotten password must not block the new one.
        clear(login_limit(request, user.username))
        return Response(status=status.HTTP_204_NO_CONTENT)


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        responses={200: CurrentUserSerializer, 403: DetailErrorSerializer},
    )
    def get(self, request):
        return Response(CurrentUserSerializer(request.user).data)


class AcceptTermsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        request=None,
        responses={200: CurrentUserSerializer, 403: DetailErrorSerializer},
    )
    def post(self, request):
        user = accept_publication_terms(user=request.user)
        return Response(CurrentUserSerializer(user).data)
