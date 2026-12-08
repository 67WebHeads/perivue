import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import API_BASE_URL from '../../config/api';
import { useNavigate } from 'react-router-dom';
import { cachedFetch, invalidate, invalidatePrefix } from '../../cache/Apicache';
import { useToast } from '../../context/ToastContext';
import {
  apiErrorMessage,
  getTodayInputValue,
  INPUT_LIMITS,
  sanitizeName,
  sanitizePhone,
  validatePatientForm,
} from '../../utils/validation';

const inputClass = `
  w-full px-3 py-2 rounded-lg text-sm
  bg-white/5 border border-white/10
  text-white placeholder-white/25
  focus:outline-none focus:border-white/30
  transition-all
`;
const textareaClass = `
  w-full px-3 py-2 rounded-lg text-sm
  bg-white/5 border border-white/10
  text-white placeholder-white/25
  focus:outline-none focus:border-white/30
  transition-all resize-none
`;
const labelClass = "block text-white/35 text-xs uppercase tracking-wider font-sans mb-1.5";

function getInitials(name = "") {
  return name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
}

function formatBirthDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  return match ? `${match[2]}/${match[3]}/${match[1]}` : "—";
}

const emptyForm = {
  first_name: "", last_name: "", birth_date: "", phone: "",
  email: "", assigned_doctor: "", sex: "",
  visual_condition: "", case_history: "", notes: "",
};

const eyes = ["od", "os"];
const prescriptionFields = [
  { key: "dsph", label: "DSPH", inputPattern: /^[+-]?\d*(?:\.\d{0,2})?$/ },
  { key: "dcyl", label: "DCYL", inputPattern: /^-?\d*(?:\.\d{0,2})?$/ },
  { key: "axis", label: "X (axis)", inputPattern: /^\d*$/ },
];

function EyePrescription({ patient, onChange }) {
  return (
    <fieldset className="grid gap-2">
      <legend className={labelClass}>Eye Prescription</legend>
      {eyes.map(eye => (
        <div key={eye} className="grid grid-cols-[2rem_repeat(3,minmax(0,1fr))] items-end gap-2">
          <span className="pb-2 text-sm text-white/70">{eye.toUpperCase()}</span>
          {prescriptionFields.map(({ key, label, inputPattern }) => {
            const name = eye + "_" + key;
            const value = patient[name];
            return (
              <label key={key} className="text-xs text-white/55">
                {label}
                {onChange ? (
                  <input
                    aria-label={eye.toUpperCase() + " " + label}
                    className={inputClass + " mt-1 disabled:opacity-50"}
                    inputMode={key === "axis" ? "numeric" : "text"}
                    placeholder="—"
                    value={value ?? ""}
                    disabled={key === "axis" && !(Number(patient[eye + "_dcyl"]) < 0)}
                    onChange={e => {
                      const next = e.target.value;
                      if (!inputPattern.test(next)) return;
                      const changes = { [name]: next || null };
                      if (key === "dcyl" && !(Number(next) < 0)) {
                        changes[eye + "_axis"] = next.trim() && Number(next) === 0 ? 0 : null;
                      } else if (key === "dcyl" && Number(patient[eye + "_axis"]) === 0) {
                        changes[eye + "_axis"] = null;
                      }
                      onChange(changes);
                    }}
                  />
                ) : <span className="block py-2 text-sm text-white/75">{value ?? "—"}</span>}
              </label>
            );
          })}
        </div>
      ))}
    </fieldset>
  );
}

// ── Custom Select ─────────────────────────────────────────────────────────────
function CustomSelect({ value, onChange, options, placeholder, name, ariaLabel }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const selected = options.find(o => o.value === value);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-label={ariaLabel}
        className="w-full px-3 py-2 rounded-lg text-sm text-left
          bg-white/5 border border-white/10 text-white
          focus:outline-none focus:border-white/30
          hover:border-white/20 transition-all flex items-center justify-between gap-2"
      >
        <span className={selected ? "text-white" : "text-white/25"}>
          {selected ? selected.label : (placeholder || "Select…")}
        </span>
        <svg className={`w-3.5 h-3.5 text-white/30 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="absolute z-[60] mt-1 w-full bg-[#0d1325] border border-white/15 rounded-lg shadow-xl overflow-hidden">
          <ul className="max-h-48 overflow-y-auto py-1">
            {options.map(opt => (
              <li key={opt.value}>
                <button type="button"
                  onClick={() => { onChange({ target: { name, value: opt.value } }); setOpen(false); }}
                  className={`w-full text-left px-3 py-2 text-sm transition-colors
                    ${opt.value === value ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}>
                  {opt.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Modal shell ───────────────────────────────────────────────────────────────
function Modal({ children, onClose, maxWidth = "max-w-2xl" }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-hidden"
      onClick={onClose}>
      <div className={`w-full ${maxWidth} bg-[#0d1325]/95 border border-white/10 rounded-2xl flex flex-col max-h-[90vh]`}
        onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

const SEX_OPTIONS = [
  { value: "M", label: "Male" },
  { value: "F", label: "Female" },
  { value: "X", label: "Other" },
];

const SORT_OPTIONS = [
  { value: "date-desc", label: "Newest first" },
  { value: "date-asc", label: "Oldest first" },
  { value: "name-asc", label: "Name: A–Z" },
  { value: "name-desc", label: "Name: Z–A" },
];

// ── Test history table inside patient modal ───────────────────────────────────
function PatientTestHistory({ patientId, authFetch }) {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    if (!patientId) return;
    // Per-patient session lists: 2 min TTL, short enough to stay reasonably fresh
    cachedFetch(
      authFetch,
      `${API_BASE_URL}/api/visual-tests/sessions/?patient_id=${patientId}`,
      { ttl: 2 * 60_000 }
    )
      .then(data => setSessions(Array.isArray(data) ? data : []))
      .catch(() => setSessions([]))
      .finally(() => setLoading(false));
  }, [patientId, authFetch]);

  if (loading) return <p className="text-white/20 text-xs text-center py-6">Loading tests…</p>;
  if (sessions.length === 0) return <p className="text-white/20 text-xs text-center py-6">No tests recorded yet</p>;

  return (
    <div className="rounded-xl border border-white/10 overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10 text-white/30 text-xs uppercase tracking-wider">
            <th className="text-left px-4 py-2.5 font-medium">Date</th>
            <th className="text-left px-4 py-2.5 font-medium">Protocol</th>
            <th className="text-left px-4 py-2.5 font-medium">Eye</th>
            <th className="text-left px-4 py-2.5 font-medium">Performed by</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {sessions.map((s, i) => (
            <tr key={s.id} className={`border-b border-white/5 ${i % 2 === 0 ? "bg-white/[0.02]" : ""}`}>
              <td className="px-4 py-2.5 text-white/40 text-xs">
                {new Date(s.session_datetime).toLocaleDateString("en-PH", {
                  year: "numeric", month: "short", day: "numeric"
                })}
              </td>
              <td className="px-4 py-2.5 text-white/70 text-xs">{s.protocol_name}</td>
              <td className="px-4 py-2.5 text-white/50 text-xs">{s.eye}</td>
              <td className="px-4 py-2.5 text-white/50 text-xs">{s.performed_by_name || "—"}</td>
              <td className="px-4 py-2.5 text-right">
                <button
                  onClick={() => navigate(`/test/results?session_id=${s.id}`)}
                  className="text-xs px-3 py-1 rounded-lg bg-white/5 border border-white/10 text-white/40 hover:text-white hover:bg-white/10 transition-all"
                >
                  View results
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function Records() {
  const { authFetch } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const todayInputValue = getTodayInputValue();

  const [patients, setPatients]           = useState([]);
  const [staff, setStaff]                 = useState([]);
  const [loading, setLoading]             = useState(true);
  const [search, setSearch]               = useState("");
  const [sortBy, setSortBy]               = useState("date-desc");
  const [selected, setSelected]           = useState(null);
  const [isEditing, setIsEditing]         = useState(false);
  const [editForm, setEditForm]           = useState({});
  const [saving, setSaving]               = useState(false);
  const [editError, setEditError]         = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting]           = useState(false);
  const [showNewTest, setShowNewTest]     = useState(false);
  const [form, setForm]                   = useState(emptyForm);
  const [submitting, setSubmitting]       = useState(false);
  const [submitIntent, setSubmitIntent]   = useState(null);
  const [error, setError]                 = useState(null);

  // Staff: 10 min TTL — rarely changes
  useEffect(() => {
    cachedFetch(authFetch, `${API_BASE_URL}/api/users/staff/`, { ttl: 10 * 60_000 })
      .then(data => setStaff(Array.isArray(data) ? data : []))
      .catch(() => setStaff([]));
  }, [authFetch]);

  // fetchPatients: uses cache for the base list, bypasses it for search queries
  // so live search still hits the server (search results aren't worth caching)
  const fetchPatients = useCallback(async (q = "", force = false) => {
    setLoading(true);
    try {
      const url = new URL(`${API_BASE_URL}/api/patients/`);
      if (q) url.searchParams.set("search", q);
      const urlStr = url.toString();

      // Only cache the un-searched base list (5 min TTL)
      // Searched variants go straight to the network every time
      const data = q
        ? await authFetch(urlStr).then(r => { if (!r.ok) throw new Error(); return r.json(); })
        : await cachedFetch(authFetch, urlStr, { ttl: 5 * 60_000, force });

      setPatients(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => { fetchPatients(); }, [fetchPatients]);

  // Debounced search — always live, never cached
  useEffect(() => {
    const t = setTimeout(() => fetchPatients(search), 300);
    return () => clearTimeout(t);
  }, [search, fetchPatients]);

  function handleFormChange(e) {
    const { name } = e.target;
    let { value } = e.target;
    if (name === "first_name" || name === "last_name") value = sanitizeName(value);
    if (name === "phone") value = sanitizePhone(value);
    setForm(prev => ({ ...prev, [name]: value }));
    setError(null);
  }

  async function handleSaveNewPatient(startTest = false) {
    const validationError = validatePatientForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setSubmitting(true);
    setSubmitIntent(startTest ? "start" : "save");
    setError(null);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/patients/`, {
        method: "POST",
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        throw new Error(apiErrorMessage(await res.json(), "Failed to create patient."));
      }
      const createdPatient = await res.json();

      // Bust the base patient list so the next load gets fresh data
      invalidatePrefix(`${API_BASE_URL}/api/patients/`);
      // Also bust dashboard stats (total_patients just went up)
      invalidate(`${API_BASE_URL}/api/visual-tests/dashboard/stats/`);

      if (startTest) {
        setShowNewTest(false);
        setForm(emptyForm);
        toast.success("Patient created. Complete the test setup.");
        navigate(`/test-menu?patient_id=${createdPatient.id}`);
      } else {
        await fetchPatients(search, true);
        setShowNewTest(false);
        setForm(emptyForm);
        toast.success("Patient created");
      }
    } catch (err) { setError(err.message); }
    finally {
      setSubmitting(false);
      setSubmitIntent(null);
    }
  }

  function handleCloseNewTest() { setShowNewTest(false); setForm(emptyForm); setError(null); }

  function handleStartEdit() {
    setEditForm({
      first_name: selected.first_name || "", last_name: selected.last_name || "",
      birth_date: selected.birth_date || "", phone: selected.phone || "",
      email: selected.email || "", assigned_doctor: selected.assigned_doctor || "",
      ...Object.fromEntries(eyes.flatMap(eye => prescriptionFields.map(({ key }) => {
        const name = eye + "_" + key;
        return [name, selected[name] ?? null];
      }))),
      sex: selected.sex || "U", visual_condition: selected.visual_condition || "",
      case_history: selected.case_history || "", notes: selected.notes || "",
    });
    setEditError(null); setIsEditing(true);
  }

  function handleEditChange(e) {
    const { name } = e.target;
    let { value } = e.target;
    if (name === "first_name" || name === "last_name") value = sanitizeName(value);
    if (name === "phone") value = sanitizePhone(value);
    setEditForm(prev => ({ ...prev, [name]: value }));
    setEditError(null);
  }

  function handleCancelEdit() { setIsEditing(false); setEditError(null); }

  async function handleSaveEdit() {
    const validationError = validatePatientForm(editForm);
    if (validationError) {
      setEditError(validationError);
      return;
    }
    setSaving(true); setEditError(null);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/patients/${selected.id}/`, {
        method: "PATCH",
        body: JSON.stringify(editForm),
      });
      if (!res.ok) {
        throw new Error(apiErrorMessage(await res.json(), "Failed to update patient."));
      }
      const updated = await res.json();

      // Bust this patient and the list so both are fresh
      invalidatePrefix(`${API_BASE_URL}/api/patients/`);

      setSelected(updated);
      setPatients(prev => prev.map(p => p.id === updated.id ? updated : p));
      setIsEditing(false);
      toast.success("Patient changes saved");
    } catch (err) { setEditError(err.message); }
    finally { setSaving(false); }
  }

  function handleCloseModal() {
    setSelected(null); setIsEditing(false);
    setEditError(null); setConfirmDelete(false);
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/patients/${selected.id}/`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete patient");

      // Bust patient list + dashboard stats (total_patients dropped)
      invalidatePrefix(`${API_BASE_URL}/api/patients/`);
      invalidate(`${API_BASE_URL}/api/visual-tests/dashboard/stats/`);

      setPatients(prev => prev.filter(p => p.id !== selected.id));
      handleCloseModal();
      toast.success("Patient deleted");
    } catch (err) { setEditError(err.message); setConfirmDelete(false); }
    finally { setDeleting(false); }
  }

  const staffOptions = [
    { value: "", label: "None" },
    ...staff.map(s => ({ value: s.full_name, label: s.full_name + (s.role === "admin" ? " (Admin)" : "") })),
  ];

  const sortedPatients = useMemo(() => {
    const sorted = [...patients];
    sorted.sort((a, b) => {
      if (sortBy === "name-asc" || sortBy === "name-desc") {
        const comparison = (a.full_name || "").localeCompare(
          b.full_name || "",
          "en",
          { sensitivity: "base" },
        );
        return sortBy === "name-asc" ? comparison : -comparison;
      }

      const comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortBy === "date-asc" ? comparison : -comparison;
    });
    return sorted;
  }, [patients, sortBy]);

  return (
    <div className="flex flex-col gap-4 font-sans">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search patient, phone, email..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          maxLength={INPUT_LIMITS.search}
          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg text-sm bg-white/5 border border-white/10 text-white placeholder-white/30 focus:outline-none focus:border-white/30 transition-all"
        />
        <div className="w-full sm:w-44">
          <CustomSelect
            name="patient-sort"
            value={sortBy}
            options={SORT_OPTIONS}
            onChange={e => setSortBy(e.target.value)}
            ariaLabel="Sort patients"
          />
        </div>
        <button
          onClick={() => setShowNewTest(true)}
          className="hidden md:flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium bg-purple-500/20 border border-purple-500/25 text-white hover:bg-purple-500/30 hover:border-purple-500/40 transition-all hover:cursor-pointer"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="6" y1="1" x2="6" y2="11" /><line x1="1" y1="6" x2="11" y2="6" />
          </svg>
          New patient
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-white/40 text-xs uppercase tracking-wider">
              <th className="text-left px-4 py-3 font-medium">Patient</th>
              <th className="text-left px-4 py-3 font-medium">Contact</th>
              <th className="text-left px-4 py-3 font-medium">Assigned doctor</th>
              <th className="text-left px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="text-center py-12 text-white/25 text-sm">Loading…</td></tr>
            ) : patients.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-12 text-white/25 text-sm">No patients found</td></tr>
            ) : sortedPatients.map((p, i) => (
              <tr key={p.id} className={`border-b border-white/5 transition-colors hover:bg-white/5 ${i % 2 === 0 ? "bg-white/[0.02]" : ""}`}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-xs font-semibold text-white/70 shrink-0">
                      {getInitials(p.full_name)}
                    </div>
                    <div>
                      <p className="text-white/80 font-medium leading-tight">{p.full_name}</p>
                      <p className="text-white/30 text-xs">{p.patient_code ? `#${p.patient_code}` : `#${String(p.id).slice(0, 8)}`}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <p className="text-white/60 text-xs">{p.phone || "—"}</p>
                  <p className="text-white/30 text-xs">{p.email || "—"}</p>
                </td>
                <td className="px-4 py-3 text-white/50 text-sm">{p.assigned_doctor || "—"}</td>
                <td className="px-4 py-3 text-white/30 text-xs">
                  {new Date(p.created_at).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" })}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => { setSelected(p); setIsEditing(false); }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white/50 hover:text-white hover:bg-white/10 hover:border-white/20 transition-all"
                  >
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-white/25">{patients.length} patient{patients.length !== 1 ? "s" : ""}</p>

      {/* ── View / Edit patient modal ── */}
      {selected && (
        <Modal onClose={handleCloseModal} maxWidth="max-w-2xl">
          <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-sm font-semibold text-white/70">
                {getInitials(selected.full_name)}
              </div>
              <div>
                <p className="text-white font-medium">{selected.full_name}</p>
                <p className="text-white/30 text-xs">{selected.patient_code ? `#${selected.patient_code}` : `#${String(selected.id).slice(0, 8)}`}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isEditing && <span className="text-xs text-yellow-400/70">Editing…</span>}
              <button onClick={handleCloseModal} className="text-white/30 hover:text-white transition-colors text-lg leading-none">✕</button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
            {!isEditing ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { label: "Email",           value: selected.email           || "—" },
                    { label: "Phone",           value: selected.phone           || "—" },
                    { label: "Sex",             value: selected.sex             || "—" },
                    { label: "Age",             value: selected.age != null ? `${selected.age} yrs old` : "—" },
                    { label: "Date of birth",   value: formatBirthDate(selected.birth_date) },
                    { label: "Assigned doctor", value: selected.assigned_doctor || "—" },
                    { label: "Patient since",   value: new Date(selected.created_at).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" }) },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <p className="text-white/30 text-xs uppercase tracking-wider mb-1">{label}</p>
                      <p className="text-white/70 text-sm">{value}</p>
                    </div>
                  ))}
                </div>

                <EyePrescription patient={selected} />

                <div className="border-t border-white/10" />
                <div>
                  <p className="text-white/30 text-xs uppercase tracking-wider mb-1.5">Visual condition</p>
                  <p className={`text-sm leading-relaxed whitespace-pre-wrap ${selected.visual_condition ? "text-white/70" : "text-white/20 italic"}`}>
                    {selected.visual_condition || "None indicated"}
                  </p>
                </div>

                <div className="border-t border-white/10" />
                <div>
                  <p className="text-white/30 text-xs uppercase tracking-wider mb-1.5">Case history</p>
                  <p className={`text-sm leading-relaxed whitespace-pre-wrap ${selected.case_history ? "text-white/70" : "text-white/20 italic"}`}>
                    {selected.case_history || "None indicated"}
                  </p>
                </div>

                <div className="border-t border-white/10" />
                {!confirmDelete ? (
                  <div className="flex gap-2">
                    <button onClick={handleStartEdit}
                      className="flex-1 py-2 rounded-lg text-sm bg-white/5 border border-white/10 text-white/50 hover:bg-white/10 hover:text-white transition-all">
                      Edit record
                    </button>
                    <button onClick={() => setConfirmDelete(true)}
                      className="px-4 py-2 rounded-lg text-sm bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all">
                      Delete
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <p className="text-white/60 text-sm text-center">
                      Are you sure you want to delete <span className="text-white font-medium">{selected.full_name}</span>? This cannot be undone.
                    </p>
                    <div className="flex gap-2">
                      <button onClick={() => setConfirmDelete(false)} disabled={deleting}
                        className="flex-1 py-2 rounded-lg text-sm bg-white/5 border border-white/10 text-white/40 hover:text-white hover:bg-white/10 transition-all disabled:opacity-50">
                        Cancel
                      </button>
                      <button onClick={handleDelete} disabled={deleting}
                        className="flex-1 py-2 rounded-lg text-sm font-medium bg-red-500/20 border border-red-500/30 text-red-400 hover:bg-red-500/30 transition-all disabled:opacity-50">
                        {deleting ? "Deleting…" : "Yes, delete"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="border-t border-white/10" />
                <div>
                  <p className="text-white/40 text-xs uppercase tracking-wider mb-3">Tests performed</p>
                  <PatientTestHistory patientId={selected.id} authFetch={authFetch} />
                </div>
              </>
            ) : (
              <>
                {editError && (
                  <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{editError}</p>
                )}
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>First name *</label>
                      <input type="text" name="first_name" value={editForm.first_name} onChange={handleEditChange} required maxLength={INPUT_LIMITS.name} autoComplete="given-name" className={inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>Last name *</label>
                      <input type="text" name="last_name" value={editForm.last_name} onChange={handleEditChange} required maxLength={INPUT_LIMITS.name} autoComplete="family-name" className={inputClass} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Date of birth * <span className="normal-case tracking-normal text-white/25">(MM/DD/YYYY)</span></label>
                      <input type="date" name="birth_date" value={editForm.birth_date} onChange={handleEditChange}
                        required max={todayInputValue} lang="en-US"
                        className={inputClass + " [color-scheme:dark]"} />
                    </div>
                    <div>
                      <label className={labelClass}>Sex *</label>
                      <CustomSelect name="sex" value={editForm.sex} onChange={handleEditChange} options={SEX_OPTIONS} placeholder="Select sex" ariaLabel="Sex" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Phone *</label>
                      <input type="tel" name="phone" value={editForm.phone} onChange={handleEditChange} placeholder="09XXXXXXXXX" required maxLength={INPUT_LIMITS.phone} inputMode="numeric" autoComplete="tel" className={inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>Email *</label>
                      <input type="email" name="email" value={editForm.email} onChange={handleEditChange} placeholder="name@gmail.com" required maxLength={INPUT_LIMITS.email} autoComplete="email" className={inputClass} />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Assigned doctor *</label>
                    <CustomSelect name="assigned_doctor" value={editForm.assigned_doctor} onChange={handleEditChange}
                      options={staffOptions.filter(option => option.value)} placeholder={staff.length === 0 ? "No doctors available" : "Select a doctor"} ariaLabel="Assigned doctor" />
                  </div>
                  <EyePrescription patient={editForm} onChange={changes => {
                    setEditForm(prev => ({ ...prev, ...changes }));
                    setEditError(null);
                  }} />
                  <div>
                    <label className={labelClass}>Visual condition *</label>
                    <textarea name="visual_condition" value={editForm.visual_condition} onChange={handleEditChange}
                      rows={3} required maxLength={INPUT_LIMITS.longText} placeholder="Enter None if there is no known condition" className={textareaClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Case history *</label>
                    <textarea name="case_history" value={editForm.case_history} onChange={handleEditChange}
                      rows={3} required maxLength={INPUT_LIMITS.longText} placeholder="Enter None if there is no relevant history" className={textareaClass} />
                  </div>
                </div>
              </>
            )}
          </div>

          {isEditing && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 shrink-0">
              <button onClick={handleCancelEdit} disabled={saving}
                className="px-4 py-2 rounded-lg text-sm bg-white/5 border border-white/10 text-white/40 hover:text-white hover:bg-white/10 transition-all disabled:opacity-50">
                Cancel
              </button>
              <button onClick={handleSaveEdit} disabled={saving}
                className="inline-flex min-w-36 items-center justify-center whitespace-nowrap px-5 py-2 rounded-lg text-sm font-medium bg-blue-500/20 border border-blue-500/25 text-blue-400 hover:bg-blue-500/30 transition-colors disabled:cursor-not-allowed disabled:opacity-50">
                {saving ? "Saving…" : "Save changes →"}
              </button>
            </div>
          )}
        </Modal>
      )}

      {/* ── New patient modal ── */}
      {showNewTest && (
        <Modal onClose={handleCloseNewTest} maxWidth="max-w-lg">
          <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-white/10 shrink-0">
            <div>
              <p className="text-white font-medium">New patient</p>
              <p className="text-white/30 text-xs mt-0.5">Enter patient information to begin</p>
            </div>
            <button onClick={handleCloseNewTest} className="text-white/30 hover:text-white transition-colors text-lg leading-none">✕</button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
            {error && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>First name *</label>
                <input type="text" name="first_name" value={form.first_name} onChange={handleFormChange} placeholder="e.g. Maria" required maxLength={INPUT_LIMITS.name} autoComplete="given-name" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Last name *</label>
                <input type="text" name="last_name" value={form.last_name} onChange={handleFormChange} placeholder="e.g. Santos" required maxLength={INPUT_LIMITS.name} autoComplete="family-name" className={inputClass} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Date of birth * <span className="normal-case tracking-normal text-white/25">(MM/DD/YYYY)</span></label>
                <input type="date" name="birth_date" value={form.birth_date} onChange={handleFormChange}
                  required max={todayInputValue} lang="en-US"
                  className={inputClass + " [color-scheme:dark]"} />
              </div>
              <div>
                <label className={labelClass}>Sex *</label>
                <CustomSelect name="sex" value={form.sex} onChange={handleFormChange} options={SEX_OPTIONS} placeholder="Select sex" ariaLabel="Sex" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Phone *</label>
                <input type="tel" name="phone" value={form.phone} onChange={handleFormChange} placeholder="09XXXXXXXXX" required maxLength={INPUT_LIMITS.phone} inputMode="numeric" autoComplete="tel" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Email *</label>
                <input type="email" name="email" value={form.email} onChange={handleFormChange} placeholder="name@gmail.com" required maxLength={INPUT_LIMITS.email} autoComplete="email" className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Assigned doctor *</label>
              <CustomSelect name="assigned_doctor" value={form.assigned_doctor} onChange={handleFormChange}
                options={staffOptions.filter(option => option.value)} placeholder={staff.length === 0 ? "No doctors available" : "Select a doctor"} ariaLabel="Assigned doctor" />
            </div>
            <EyePrescription patient={form} onChange={changes => {
              setForm(prev => ({ ...prev, ...changes }));
              setError(null);
            }} />
            <div>
              <label className={labelClass}>Visual condition *</label>
              <textarea name="visual_condition" value={form.visual_condition} onChange={handleFormChange}
                rows={3} required maxLength={INPUT_LIMITS.longText} placeholder="Enter None if there is no known condition" className={textareaClass} />
            </div>
            <div>
              <label className={labelClass}>Case history *</label>
              <textarea name="case_history" value={form.case_history} onChange={handleFormChange}
                rows={3} required maxLength={INPUT_LIMITS.longText} placeholder="Enter None if there is no relevant history" className={textareaClass} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-white/10 shrink-0">
            <button onClick={handleCloseNewTest}
              className="px-4 py-2 rounded-lg text-sm bg-white/5 border border-white/10 text-white/40 hover:text-white hover:bg-white/10 transition-all">
              Cancel
            </button>
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => handleSaveNewPatient(false)} disabled={submitting}
                className="inline-flex min-w-32 items-center justify-center whitespace-nowrap px-4 py-2 rounded-lg text-sm font-medium bg-white/5 border border-white/10 text-white/70 hover:bg-white/10 hover:text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50">
                {submitting && submitIntent === "save" ? "Saving…" : "Save patient"}
              </button>
              <button onClick={() => handleSaveNewPatient(true)} disabled={submitting}
                className="inline-flex min-w-40 items-center justify-center whitespace-nowrap px-5 py-2 rounded-lg text-sm font-medium bg-purple-500/20 border border-purple-500/25 text-white hover:bg-purple-500/30 transition-colors disabled:cursor-not-allowed disabled:opacity-50">
                {submitting && submitIntent === "start" ? "Creating…" : "Save & Start Test →"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
