import { useEffect, useMemo, useState } from "react";
import { createPayslip, getPayslips } from "./services/api";

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const emptyForm = () => ({
  name: "",
  empid: "",
  designation: "",
  basicsalary: "",
  hra: "",
  deductions: "",
  month: monthNames[new Date().getMonth()],
  year: new Date().getFullYear(),
});

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

async function downloadPayslip(payslip) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const left = 20;
  const right = pageWidth - left;

  pdf.setFillColor(29, 78, 70);
  pdf.rect(0, 0, pageWidth, 54, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(10);
  pdf.text("PEOPLE OPERATIONS  /  PAYROLL", left, 19);
  pdf.setFontSize(24);
  pdf.setFont("helvetica", "bold");
  pdf.text("Salary slip", left, 34);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text(`${payslip.month} ${payslip.year}`, left, 45);

  pdf.setTextColor(40, 48, 47);
  pdf.setFontSize(10);
  pdf.text("EMPLOYEE", left, 72);
  pdf.setFontSize(16);
  pdf.setFont("helvetica", "bold");
  pdf.text(payslip.name || "Employee name", left, 82);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(100, 110, 108);
  pdf.text(`${payslip.designation || "Designation"} / ID ${payslip.empid || "-"}`, left, 90);

  pdf.setDrawColor(225, 230, 228);
  pdf.line(left, 105, right, 105);
  pdf.setTextColor(40, 48, 47);
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.text("Earnings & deductions", left, 119);
  pdf.setFont("helvetica", "normal");

  const rows = [
    ["Basic salary", payslip.basicsalary],
    ["House rent allowance", payslip.hra],
    ["Deductions", -Number(payslip.deductions || 0)],
  ];
  let rowY = 138;
  rows.forEach(([label, amount]) => {
    pdf.setTextColor(92, 102, 99);
    pdf.text(label, left, rowY);
    pdf.setTextColor(40, 48, 47);
    pdf.text(`INR ${money(Math.abs(amount))}${amount < 0 ? "  (deducted)" : ""}`, right, rowY, {
      align: "right",
    });
    rowY += 17;
  });

  pdf.setFillColor(239, 245, 242);
  pdf.roundedRect(left, 196, right - left, 32, 3, 3, "F");
  pdf.setTextColor(29, 78, 70);
  pdf.setFont("helvetica", "bold");
  pdf.text("NET PAY", left + 10, 216);
  pdf.setFontSize(14);
  pdf.text(`INR ${money(payslip.netsalary)}`, right - 10, 216, { align: "right" });
  pdf.setFont("helvetica", "normal");

  pdf.setTextColor(135, 143, 140);
  pdf.setFontSize(9);
  pdf.text("This payslip was generated electronically.", left, 255);
  const safeName = (payslip.name || "employee").trim().replace(/[^a-z0-9]+/gi, "-");
  pdf.save(`payslip-${safeName}-${payslip.month}-${payslip.year}.pdf`);
}

function App() {
  const [form, setForm] = useState(emptyForm);
  const [payslips, setPayslips] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getPayslips()
      .then(setPayslips)
      .catch(() => setError("Could not load payslips. Check that the backend is running."))
      .finally(() => setLoading(false));
  }, []);

  const netSalary = useMemo(
    () => (Number(form.basicsalary) || 0) + (Number(form.hra) || 0) - (Number(form.deductions) || 0),
    [form.basicsalary, form.hra, form.deductions],
  );
  const preview = selected || { ...form, netsalary: netSalary };
  const validAmounts =
    form.basicsalary !== "" &&
    form.hra !== "" &&
    form.deductions !== "" &&
    Number(form.basicsalary) >= 0 &&
    Number(form.hra) >= 0 &&
    Number(form.deductions) >= 0 &&
    netSalary >= 0;
  const formIsValid =
    form.name.trim() &&
    form.empid.trim() &&
    form.designation.trim() &&
    form.month &&
    Number(form.year) >= 2000 &&
    validAmounts;

  function updateForm(event) {
    const { name, value } = event.target;
    setSelected(null);
    setNotice("");
    setError("");
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!formIsValid) {
      setError(netSalary < 0 ? "Deductions cannot exceed total earnings." : "Complete all fields with valid amounts.");
      return;
    }

    const payslip = {
      name: form.name.trim(),
      empid: form.empid.trim(),
      designation: form.designation.trim(),
      basicsalary: Number(form.basicsalary),
      hra: Number(form.hra),
      deductions: Number(form.deductions),
      netsalary: netSalary,
      month: form.month,
      year: Number(form.year),
      createdAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      const saved = await createPayslip(payslip);
      setPayslips((current) => [saved, ...current]);
      setSelected(saved);
      setForm(emptyForm());
      setNotice("Payslip saved to your records.");
    } catch {
      setError("Could not save this payslip. Check that the backend is running and try again.");
    } finally {
      setSaving(false);
    }
  }

  const sortedPayslips = [...payslips].sort((a, b) => {
    const dateA = new Date(a.createdAt || `${a.year}-${a.month}-01`).getTime();
    const dateB = new Date(b.createdAt || `${b.year}-${b.month}-01`).getTime();
    return dateB - dateA;
  });

  async function handleDownload(payslip) {
    try {
      await downloadPayslip(payslip);
      setError("");
    } catch {
      setError("Could not generate the PDF. Please try again.");
    }
  }

  return (
    <main className="min-h-screen w-full px-4 py-8 bg-gray-200">
      <header className="mb-6 bg-gray-700">
        <h1 className="mb-1 text-2xl font-bold text-white text-center">Payslip Generator</h1>
        <p className="text-white text-center">Enter employee and salary details to create a payslip.</p>
      </header>

      {error && <p className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-red-700" role="alert">{error}</p>}
      {notice && <p className="mb-4 rounded border border-green-300 bg-green-50 p-3 text-green-700" role="status">{notice}</p>}

      <section className="grid gap-6 md:grid-cols-2" id="create">
        <form className="rounded border border-gray-300 bg-white p-5" onSubmit={handleSubmit}>
          <h2 className="mb-4 text-lg font-semibold">Create a payslip</h2>

          <h3 className="mb-3 font-medium">Employee information</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Employee name
              <input className="rounded border border-gray-300 px-3 py-2" name="name" value={form.name} onChange={updateForm} placeholder="Enter your name" autoComplete="name" required />
            </label>
            <label className="grid gap-1 text-sm">
              Employee ID
              <input className="rounded border border-gray-300 px-3 py-2" name="empid" value={form.empid} onChange={updateForm} placeholder="Enter employee ID" required />
            </label>
            <label className="grid gap-1 text-sm sm:col-span-2">
              Designation
              <input className="rounded border border-gray-300 px-3 py-2" name="designation" value={form.designation} onChange={updateForm} placeholder="Enter your designation" required />
            </label>
          </div>

          <h3 className="mb-3 mt-5 font-medium">Salary information</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Basic salary (INR)
              <input className="rounded border border-gray-300 px-3 py-2" name="basicsalary" type="number" min="0" step="0.01" value={form.basicsalary} onChange={updateForm} placeholder="Enter basic salary" required />
            </label>
            <label className="grid gap-1 text-sm">
              House rent allowance (INR)
              <input className="rounded border border-gray-300 px-3 py-2" name="hra" type="number" min="0" step="0.01" value={form.hra} onChange={updateForm} placeholder="Enter HRA" required />
            </label>
            <label className="grid gap-1 text-sm">
              Deductions (INR)
              <input className="rounded border border-gray-300 px-3 py-2" name="deductions" type="number" min="0" step="0.01" value={form.deductions} onChange={updateForm} placeholder="Enter deductions" required />
            </label>
            <label className="grid gap-1 text-sm">
              Pay month
              <select className="rounded border border-gray-300 bg-white px-3 py-2" name="month" value={form.month} onChange={updateForm}>
                {monthNames.map((month) => <option key={month}>{month}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Pay year
              <input className="rounded border border-gray-300 px-3 py-2" name="year" type="number" min="2000" max="2100" value={form.year} onChange={updateForm} required />
            </label>
          </div>

          <p className="my-4 rounded bg-gray-100 p-3 font-semibold">Estimated net salary: ₹{money(netSalary)}</p>
          <button className="cursor-pointer rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save payslip"}
          </button>
        </form>

        <section className="rounded border border-gray-300 bg-white p-5">
          <h2 className="mb-4 text-lg font-semibold">Payslip preview</h2>
          <p><strong>Employee:</strong> {preview.name || "—"}</p>
          <p><strong>Employee ID:</strong> {preview.empid || "—"}</p>
          <p><strong>Designation:</strong> {preview.designation || "—"}</p>
          <p><strong>Pay period:</strong> {preview.month || "—"} {preview.year || ""}</p>
          <hr className="my-4 border-gray-300" />
          <p><strong>Basic salary:</strong> ₹{money(preview.basicsalary)}</p>
          <p><strong>House rent allowance:</strong> ₹{money(preview.hra)}</p>
          <p><strong>Deductions:</strong> ₹{money(preview.deductions)}</p>
          <p className="mt-4 border-t border-gray-300 pt-3 text-lg font-bold">Net salary: ₹{money(preview.netsalary)}</p>
          <button className="mt-4 cursor-pointer rounded border text-white border-gray-400 bg-red-700 px-4 py-2 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50" type="button" disabled={!preview.name || !preview.empid || (!validAmounts && !selected)} onClick={() => handleDownload(preview)}>
            Download PDF
          </button>
        </section>
      </section>

      <section className="mt-8 rounded border border-gray-300 bg-white p-5" id="history">
        <h2 className="mb-4 text-lg font-semibold">Saved payslips ({payslips.length})</h2>
        {loading ? (
          <p className="text-gray-600">Loading payslips...</p>
        ) : payslips.length === 0 ? (
          <p className="text-gray-600">No payslips saved yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-300">
                  <th className="px-3 py-2">Employee</th>
                  <th className="px-3 py-2">Employee ID</th>
                  <th className="px-3 py-2">Pay period</th>
                  <th className="px-3 py-2">Net salary</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedPayslips.map((item) => (
                  <tr key={item.id} className={`border-b border-gray-200 hover:bg-gray-50 ${selected?.id === item.id ? "bg-blue-50" : ""}`} onClick={() => setSelected(item)}>
                    <td className="px-3 py-2">{item.name}<div className="text-xs text-gray-600">{item.designation}</div></td>
                    <td className="px-3 py-2">{item.empid}</td>
                    <td className="px-3 py-2">{item.month} {item.year}</td>
                    <td className="px-3 py-2">₹{money(item.netsalary)}</td>
                    <td className="px-3 py-2">
                      <button className="cursor-pointer underline " type="button" onClick={(event) => { event.stopPropagation(); handleDownload(item); }}>
                        Download PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default App;
