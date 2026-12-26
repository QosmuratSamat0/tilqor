from common.feedback import FeedbackError


class PracticeError(FeedbackError):
    pass


class PracticeNotFound(PracticeError):
    status_code = 404


class PracticeConflict(PracticeError):
    status_code = 409
