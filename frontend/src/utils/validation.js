export const INPUT_LIMITS = {
  name: 128,
  fullName: 255,
  email: 254,
  phone: 11,
  longText: 2000,
  search: 100,
};

export const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
export const PHONE_PATTERN = /^09\d{9}$/;
export const GMAIL_PATTERN = /^[A-Z0-9._%+-]+@gmail\.com$/i;
export const CEU_EMAIL_PATTERN = /^[A-Z0-9._%+-]+@ceu\.edu\.ph$/i;

export function sanitizeName(value, maxLength = INPUT_LIMITS.name) {
  return value
    .replace(/[^\p{L}\p{M} .'-]/gu, "")
    .slice(0, maxLength);
}

export function sanitizePhone(value) {
  return value.replace(/\D/g, "").slice(0, INPUT_LIMITS.phone);
}

export function getTodayInputValue() {
  const now = new Date();
  const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return localTime.toISOString().slice(0, 10);
}

export function validateName(value, label = "Name", maxLength = INPUT_LIMITS.name) {
  const cleaned = value.trim();
  if (!cleaned) return `${label} is required.`;
  if (cleaned.length > maxLength) return `${label} must be ${maxLength} characters or fewer.`;
  if (!NAME_PATTERN.test(cleaned)) {
    return `${label} can only contain letters, spaces, apostrophes, hyphens, or periods.`;
  }
  return null;
}

export function validatePhone(value) {
  const cleaned = value.trim();
  if (!cleaned) return "Phone number is required.";
  return PHONE_PATTERN.test(cleaned)
    ? null
    : "Phone number must contain exactly 11 digits and start with 09.";
}

export function validateGmail(value) {
  const cleaned = value.trim();
  if (!cleaned) return "Email is required.";
  return GMAIL_PATTERN.test(cleaned)
    ? null
    : "Email must be a valid @gmail.com address.";
}

export function validateBirthDate(value) {
  if (!value) return "Date of birth is required.";

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "Choose a valid date of birth (MM/DD/YYYY).";

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day);
  const isRealDate =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;

  if (!isRealDate) return "Choose a valid date of birth (MM/DD/YYYY).";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date > today) return "Date of birth cannot be in the future.";
  return null;
}

export function validateCeuEmail(value) {
  const cleaned = value.trim();
  if (!cleaned) return "Email is required.";
  return CEU_EMAIL_PATTERN.test(cleaned)
    ? null
    : "Email must be a valid @ceu.edu.ph address.";
}

function validatePrescription(form, eye) {
  for (const [field, min, max] of [["dsph", -20, 20], ["dcyl", -10, 0]]) {
    const value = form[eye + "_" + field];
    if (value == null || value === "") continue;
    if (!/^[+-]?(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value) || Number(value) < min || Number(value) > max) {
      return `${eye.toUpperCase()} ${field.toUpperCase()} must be between ${min} and ${max}, with up to two decimal places.`;
    }
  }
  if (Number(form[eye + "_dcyl"]) < 0) {
    const axis = form[eye + "_axis"];
    if (!/^\d+$/.test(axis) || Number(axis) < 1 || Number(axis) > 180) {
      return `Enter a whole-number ${eye.toUpperCase()} axis from 1 to 180.`;
    }
  }
  return null;
}

export function validatePatientForm(form) {
  const validations = [
    validateName(form.first_name, "First name"),
    validateName(form.last_name, "Last name"),
    validateBirthDate(form.birth_date),
    !form.sex || form.sex === "U" ? "Sex is required." : null,
    validatePhone(form.phone || ""),
    validateGmail(form.email || ""),
    !(form.assigned_doctor || "").trim() ? "Assigned doctor is required." : null,
    validatePrescription(form, "od"),
    validatePrescription(form, "os"),
    !(form.visual_condition || "").trim() ? "Visual condition is required." : null,
    !(form.case_history || "").trim() ? "Case history is required." : null,
  ];

  for (const [label, value] of [
    ["Visual condition", form.visual_condition],
    ["Case history", form.case_history],
    ["Notes", form.notes],
  ]) {
    if ((value || "").trim().length > INPUT_LIMITS.longText) {
      validations.push(`${label} must be ${INPUT_LIMITS.longText} characters or fewer.`);
    }
  }

  return validations.find(Boolean) || null;
}

export function apiErrorMessage(data, fallback) {
  if (typeof data?.error === "string") return data.error;
  if (!data || typeof data !== "object") return fallback;

  const first = Object.values(data).flat()[0];
  return typeof first === "string" ? first : fallback;
}
