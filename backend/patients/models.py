import uuid
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from config.validators import (
    validate_gmail,
    validate_person_name,
    validate_ph_mobile,
)


def generate_patient_code():
    today = timezone.now().strftime("%Y%m%d")
    prefix = f"PV-{today}-"
    last = (
        Patient.objects.filter(patient_code__startswith=prefix)
        .order_by("patient_code")
        .last()
    )
    if last and last.patient_code:
        try:
            last_number = int(last.patient_code.split("-")[-1])
        except ValueError:
            last_number = 0
    else:
        last_number = 0
    return f"{prefix}{str(last_number + 1).zfill(4)}"


class Patient(models.Model):
    SEX_CHOICES = [
        ("M", "Male"),
        ("F", "Female"),
        ("X", "Non-binary / Other"),
        ("U", "Unknown"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    patient_code = models.CharField(max_length=64, blank=True, null=True, unique=True)
    first_name = models.CharField(max_length=128, validators=[validate_person_name])
    last_name = models.CharField(max_length=128, validators=[validate_person_name])
    sex = models.CharField(max_length=1, choices=SEX_CHOICES, default="U")
    birth_date = models.DateField(blank=True, null=True)
    phone = models.CharField(
        max_length=11,
        blank=True,
        null=True,
        validators=[validate_ph_mobile],
    )
    email = models.EmailField(
        blank=True,
        null=True,
        validators=[validate_gmail],
    )
    assigned_doctor = models.CharField(max_length=128, blank=True, null=True)
    od_dsph = models.DecimalField(
        max_digits=4, decimal_places=2,
        blank=True, null=True, validators=[MinValueValidator(-20), MaxValueValidator(20)],
    )
    od_dcyl = models.DecimalField(
        max_digits=4, decimal_places=2,
        blank=True, null=True, validators=[MinValueValidator(-10), MaxValueValidator(0)],
    )
    od_axis = models.PositiveSmallIntegerField(
        blank=True, null=True, validators=[MinValueValidator(0), MaxValueValidator(180)],
    )
    os_dsph = models.DecimalField(
        max_digits=4, decimal_places=2,
        blank=True, null=True, validators=[MinValueValidator(-20), MaxValueValidator(20)],
    )
    os_dcyl = models.DecimalField(
        max_digits=4, decimal_places=2,
        blank=True, null=True, validators=[MinValueValidator(-10), MaxValueValidator(0)],
    )
    os_axis = models.PositiveSmallIntegerField(
        blank=True, null=True, validators=[MinValueValidator(0), MaxValueValidator(180)],
    )
    visual_condition = models.TextField(blank=True, null=True)
    case_history = models.TextField(blank=True, null=True)
    notes = models.TextField(blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "patients"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.first_name} {self.last_name}"

    def save(self, *args, **kwargs):
        if not self.patient_code:
            self.patient_code = generate_patient_code()
        super().save(*args, **kwargs)

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def age(self):
        if not self.birth_date:
            return None
        today = timezone.now().date()
        return (
            today.year
            - self.birth_date.year
            - ((today.month, today.day) < (self.birth_date.month, self.birth_date.day))
        )
