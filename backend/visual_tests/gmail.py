import base64
from email import policy

import requests
from django.conf import settings


class ReportEmailError(Exception):
    pass


def send_report_via_gmail(message):
    if not all((settings.GMAIL_CLIENT_ID, settings.GMAIL_CLIENT_SECRET,
                settings.GMAIL_REFRESH_TOKEN, settings.DEFAULT_FROM_EMAIL)):
        raise ReportEmailError("The clinic's Gmail sender setup is incomplete.")

    try:
        token = requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                "grant_type": "refresh_token",
                "client_id": settings.GMAIL_CLIENT_ID,
                "client_secret": settings.GMAIL_CLIENT_SECRET,
                "refresh_token": settings.GMAIL_REFRESH_TOKEN,
            },
            timeout=10,
        )
        token.raise_for_status()
        access_token = token.json()["access_token"]
    except (requests.RequestException, ValueError, KeyError) as exc:
        raise ReportEmailError("Gmail authorization failed. Check the clinic's OAuth credentials and refresh token.") from exc

    raw = base64.urlsafe_b64encode(message.as_bytes(policy=policy.SMTP)).decode("ascii")
    try:
        sent = requests.post(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
            headers={"Authorization": f"Bearer {access_token}"},
            json={"raw": raw},
            timeout=25,
        )
        sent.raise_for_status()
    except requests.HTTPError as exc:
        raise ReportEmailError(f"Gmail rejected the report (HTTP {sent.status_code}).") from exc
    except requests.RequestException as exc:
        raise ReportEmailError("Could not confirm delivery with Gmail. Check the clinic's Sent folder before retrying.") from exc
