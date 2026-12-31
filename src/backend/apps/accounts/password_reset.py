"""Password reset by email (FR-01, TIL-39)."""

import logging
from threading import Thread

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError
from django.core.mail import EmailMessage
from django.db import transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlencode, urlsafe_base64_decode, urlsafe_base64_encode

from apps.accounts.models import User
from apps.accounts.services import is_reserved_username
from common.feedback import FeedbackError

logger = logging.getLogger(__name__)

EMAIL_SUBJECT = "Tilqor: құпиясөзді қалпына келтіру / восстановление пароля"
EMAIL_BODY = """\
Сәлеметсіз бе!

Tilqor аккаунтыңыздың құпиясөзін қалпына келтіру сұралды.{username_kk}
Жаңа құпиясөз орнату үшін мына сілтемені ашыңыз:

{link}

Сілтеме 1 сағат бойы жарамды және бір рет қана қолданылады.
Егер мұны сіз сұрамасаңыз, бұл хатты елемеңіз: құпиясөзіңіз өзгермейді.

---

Здравствуйте!

Получен запрос на восстановление пароля от вашего аккаунта Tilqor.{username_ru}
Чтобы задать новый пароль, откройте ссылку:

{link}

Ссылка действует 1 час и только один раз.
Если вы не отправляли запрос, не обращайте внимания на это письмо: пароль не изменится.
"""


class InvalidResetLink(FeedbackError):
    def __init__(self):
        super().__init__(
            "This password reset link is invalid or has expired.", code="reset_link_invalid"
        )


def can_reset_password(user: User) -> bool:
    """Seed accounts, inactive accounts and accounts without a password are excluded."""
    return (
        user.is_active and user.has_usable_password() and not is_reserved_username(user.username)
    )


def reset_link(user: User) -> str:
    """Build the frontend link. A browser never sends the part after `#` to a server."""
    fragment = urlencode(
        {
            "uid": urlsafe_base64_encode(force_bytes(user.pk)),
            "token": default_token_generator.make_token(user),
        }
    )
    return f"{settings.FRONTEND_URL}/reset-password#{fragment}"


def _shown_username(user: User) -> str:
    """Return the username, or "" if it could carry someone else's text or link into the email.

    Registration does not confirm the email, so the username may be written by a stranger.
    """
    if "." in user.username:  # Mail clients turn names such as "evil.example" into links.
        return ""
    try:
        UnicodeUsernameValidator()(user.username)
    except ValidationError:
        return ""
    return user.username


def build_reset_email(user: User) -> EmailMessage:
    username = _shown_username(user)
    body = EMAIL_BODY.format(
        link=reset_link(user),
        username_kk=f"\nПайдаланушы атыңыз: {username}" if username else "",
        username_ru=f"\nВаше имя пользователя: {username}" if username else "",
    )
    return EmailMessage(subject=EMAIL_SUBJECT, body=body, to=[user.email])


def _send(messages: list[EmailMessage]) -> None:
    for message in messages:
        try:
            message.send()
        except Exception as error:
            # Only the error type: its text can contain the address.
            logger.error("Password reset email was not sent: %s", type(error).__name__)


def send_in_background(messages: list[EmailMessage]) -> None:
    """Send after the response, so its time and status do not show whether the email exists."""
    Thread(target=_send, args=(messages,), name="password-reset-email").start()


def request_password_reset(*, email: str) -> None:
    """Send a reset link to the account with this email, if there is one."""
    # The link goes to the stored address, never to the typed one.
    users = User.objects.filter(email__iexact=email)
    messages = [build_reset_email(user) for user in users if can_reset_password(user)]
    if messages:
        send_in_background(messages)


@transaction.atomic
def reset_password(*, uid: str, token: str, password: str) -> User:
    """Set a new password. This makes the link and all sessions of the user invalid.

    Raises InvalidResetLink, or ValidationError if the password breaks the rules.
    """
    try:
        user_id = int(force_str(urlsafe_base64_decode(uid)))
        # The lock lets only one of two parallel requests use the link.
        user = User.objects.select_for_update().get(pk=user_id)
    except (ValueError, OverflowError, User.DoesNotExist):
        raise InvalidResetLink() from None
    if not can_reset_password(user) or not default_token_generator.check_token(user, token):
        raise InvalidResetLink()
    validate_password(password, user=user)
    user.set_password(password)
    user.save(update_fields=["password"])
    return user
