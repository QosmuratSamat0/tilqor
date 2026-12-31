from django.contrib.auth import authenticate, login, logout
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.api.serializers import (
    CurrentUserSerializer,
    LoginSerializer,
    RegisterSerializer,
)
from apps.accounts.services import accept_publication_terms, register_user
from apps.core.rate_limits import client_ip, consume, refund
from common.serializers import (
    AnyErrorSerializer,
    DetailErrorSerializer,
    FieldErrorsSerializer,
)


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
        address = client_ip(request)
        # The case of a username must not give extra attempts.
        username = serializer.validated_data["username"].casefold()
        limits = (("login", f"{address}|{username}"), ("login_ip", address))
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
