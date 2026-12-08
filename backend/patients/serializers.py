from rest_framework import serializers
from django.utils import timezone
from .models import Patient

PRESCRIPTION_FIELDS = ["od_dsph", "od_dcyl", "od_axis", "os_dsph", "os_dcyl", "os_axis"]

PATIENT_WRITE_FIELDS = [
    "first_name",
    "last_name",
    "sex",
    "birth_date",
    "phone",
    "email",
    "assigned_doctor",
    *PRESCRIPTION_FIELDS,
    "visual_condition",
    "case_history",
    "notes",
]


class PatientListSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    age = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = [
            "id",
            "patient_code",
            "first_name",
            "last_name",
            "full_name",
            "age",
            "sex",
            "birth_date",
            "phone",
            "email",
            "assigned_doctor",
            *PRESCRIPTION_FIELDS,
            "visual_condition",
            "case_history",
            "notes",
            "created_at",
        ]

    def get_full_name(self, obj):
        return obj.full_name

    def get_age(self, obj):
        return obj.age


class PatientDetailSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    age = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = [
            "id",
            "patient_code",
            "first_name",
            "last_name",
            "full_name",
            "age",
            "sex",
            "birth_date",
            "phone",
            "email",
            "assigned_doctor",
            *PRESCRIPTION_FIELDS,
            "visual_condition",
            "case_history",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "patient_code",
            "full_name",
            "age",
            "created_at",
            "updated_at",
        ]

    def get_full_name(self, obj):
        return obj.full_name

    def get_age(self, obj):
        return obj.age


class PatientWriteValidationMixin:
    TEXT_LIMIT = 2000

    def validate_birth_date(self, value):
        if value and value > timezone.now().date():
            raise serializers.ValidationError("Birth date cannot be in the future.")
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        for field in ("first_name", "last_name"):
            if field in attrs:
                attrs[field] = " ".join(attrs[field].strip().split())

        for field in ("phone", "email", "assigned_doctor"):
            if field in attrs and isinstance(attrs[field], str):
                cleaned = attrs[field].strip()
                attrs[field] = cleaned or None

        for eye in ("od", "os"):
            cyl_key, axis_key = f"{eye}_dcyl", f"{eye}_axis"
            if cyl_key not in attrs and axis_key not in attrs:
                continue
            cylinder = attrs.get(cyl_key, getattr(self.instance, cyl_key, None))
            axis = attrs.get(axis_key, getattr(self.instance, axis_key, None))
            if cylinder is None or cylinder == 0:
                if attrs.get(axis_key) not in (None, 0):
                    raise serializers.ValidationError({axis_key: f"{eye.upper()} axis requires a negative DCYL."})
                attrs[axis_key] = 0 if cylinder == 0 else None
            elif not axis:
                raise serializers.ValidationError({axis_key: f"Enter an {eye.upper()} axis from 1 to 180."})

        if attrs.get("email"):
            attrs["email"] = attrs["email"].lower()

        for field in ("visual_condition", "case_history", "notes"):
            if field not in attrs or attrs[field] is None:
                continue
            cleaned = attrs[field].strip()
            if len(cleaned) > self.TEXT_LIMIT:
                raise serializers.ValidationError({
                    field: f"Must be {self.TEXT_LIMIT} characters or fewer."
                })
            attrs[field] = cleaned or None
        return attrs


class PatientCreateSerializer(PatientWriteValidationMixin, serializers.ModelSerializer):
    birth_date = serializers.DateField(
        required=True,
        allow_null=False,
        input_formats=["%Y-%m-%d"],
        error_messages={
            "required": "Date of birth is required.",
            "null": "Date of birth is required.",
            "invalid": "Choose a valid date of birth.",
        },
    )

    class Meta:
        model = Patient
        fields = PATIENT_WRITE_FIELDS

    def validate(self, attrs):
        attrs = super().validate(attrs)
        required_fields = {
            "first_name": "First name is required.",
            "last_name": "Last name is required.",
            "birth_date": "Date of birth is required.",
            "phone": "Phone number is required.",
            "email": "Email is required.",
            "assigned_doctor": "Assigned doctor is required.",
            "visual_condition": "Visual condition is required. Enter None if not applicable.",
            "case_history": "Case history is required. Enter None if not applicable.",
        }
        errors = {
            field: message
            for field, message in required_fields.items()
            if attrs.get(field) in (None, "")
        }
        if attrs.get("sex") in (None, "", "U"):
            errors["sex"] = "Sex is required."
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    def create(self, validated_data):
        return Patient.objects.create(**validated_data)


class PatientUpdateSerializer(PatientWriteValidationMixin, serializers.ModelSerializer):
    birth_date = serializers.DateField(
        required=False,
        allow_null=False,
        input_formats=["%Y-%m-%d"],
        error_messages={
            "null": "Date of birth is required.",
            "invalid": "Choose a valid date of birth.",
        },
    )

    class Meta:
        model = Patient
        fields = PATIENT_WRITE_FIELDS
