from django.test import SimpleTestCase, TestCase

from .serializers import PatientCreateSerializer, PatientDetailSerializer, PatientUpdateSerializer


class PatientValidationTests(SimpleTestCase):
    def valid_payload(self, **overrides):
        payload = {
            "first_name": "Maria",
            "last_name": "Dela Cruz",
            "phone": "09123456789",
            "email": "maria@gmail.com",
            "sex": "F",
            "birth_date": "2000-01-01",
            "assigned_doctor": "Dr. Reyes",
            "visual_condition": "None",
            "case_history": "None",
        }
        payload.update(overrides)
        return payload

    def test_invalid_prescription(self):
        for fields, key in [
            ({"od_dsph": "20.01"}, "od_dsph"),
            ({"os_dsph": "-20.01"}, "os_dsph"),
            ({"od_dcyl": "0.01"}, "od_dcyl"),
            ({"os_dcyl": "-10.01"}, "os_dcyl"),
            ({"od_dcyl": "-0.25"}, "od_axis"),
            ({"os_dcyl": "-1", "os_axis": 181}, "os_axis"),
            ({"od_dcyl": "0", "od_axis": 90}, "od_axis"),
        ]:
            with self.subTest(fields=fields):
                serializer = PatientCreateSerializer(data=self.valid_payload(**fields))
                self.assertFalse(serializer.is_valid())
                self.assertIn(key, serializer.errors)

    def test_names_reject_numbers(self):
        serializer = PatientCreateSerializer(
            data=self.valid_payload(first_name="Maria2")
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("first_name", serializer.errors)

    def test_name_allows_common_punctuation(self):
        serializer = PatientCreateSerializer(
            data=self.valid_payload(first_name="Anne-Marie", last_name="O'Neil Jr.")
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_phone_requires_09_and_exactly_11_digits(self):
        for phone in ("08123456789", "0912345678", "091234567890"):
            with self.subTest(phone=phone):
                serializer = PatientCreateSerializer(
                    data=self.valid_payload(phone=phone)
                )
                self.assertFalse(serializer.is_valid())
                self.assertIn("phone", serializer.errors)

    def test_email_requires_gmail_domain(self):
        serializer = PatientCreateSerializer(
            data=self.valid_payload(email="maria@yahoo.com")
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("email", serializer.errors)

    def test_phone_and_email_are_required(self):
        serializer = PatientCreateSerializer(
            data=self.valid_payload(phone="", email="")
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("phone", serializer.errors)
        self.assertIn("email", serializer.errors)

    def test_incomplete_registration_is_rejected(self):
        serializer = PatientCreateSerializer(data={
            "first_name": "Maria",
            "last_name": "Santos",
            "birth_date": "2000-01-01",
        })

        self.assertFalse(serializer.is_valid())
        for field in (
            "sex",
            "phone",
            "email",
            "assigned_doctor",
            "visual_condition",
            "case_history",
        ):
            self.assertIn(field, serializer.errors)

    def test_birth_date_is_required(self):
        serializer = PatientCreateSerializer(
            data=self.valid_payload(birth_date=None)
        )

        self.assertFalse(serializer.is_valid())
        self.assertEqual(
            str(serializer.errors["birth_date"][0]),
            "Date of birth is required.",
        )

    def test_invalid_date_uses_user_facing_message(self):
        serializer = PatientCreateSerializer(
            data=self.valid_payload(birth_date="01/01/2000")
        )

        self.assertFalse(serializer.is_valid())
        self.assertEqual(str(serializer.errors["birth_date"][0]), "Choose a valid date of birth.")

    def test_future_birth_date_is_rejected(self):
        serializer = PatientCreateSerializer(
            data=self.valid_payload(birth_date="2999-01-01")
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("birth_date", serializer.errors)

class PatientPrescriptionTests(TestCase):
    def test_prescription_round_trip_and_partial_update(self):
        from .models import Patient

        patient = Patient.objects.create(first_name="Test", last_name="Patient")
        self.assertIsNone(PatientDetailSerializer(patient).data["od_dcyl"])
        update = PatientUpdateSerializer(patient, partial=True, data={
            "od_dsph": "-20.00", "od_dcyl": "-10.00", "od_axis": 180,
            "os_dsph": "20.00", "os_dcyl": "0.00",
        })
        self.assertTrue(update.is_valid(), update.errors)
        update.save()
        patient.refresh_from_db()
        data = PatientDetailSerializer(patient).data
        self.assertEqual((data["od_dsph"], data["od_dcyl"], data["od_axis"]), ("-20.00", "-10.00", 180))
        self.assertEqual((data["os_dsph"], data["os_dcyl"], data["os_axis"]), ("20.00", "0.00", 0))
        update = PatientUpdateSerializer(patient, data={"od_dcyl": "0"}, partial=True)
        self.assertTrue(update.is_valid(), update.errors)
        update.save()
        patient.refresh_from_db()
        self.assertEqual(patient.od_axis, 0)
