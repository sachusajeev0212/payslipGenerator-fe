import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

export async function getPayslips() {
  const response = await axios.get(`${API_URL}/payslips`);
  return response.data;
}

export async function createPayslip(payslip) {
  const response = await axios.post(`${API_URL}/payslips`, payslip);
  return response.data;
}
