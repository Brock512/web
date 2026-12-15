import { Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import LicenseGate from "@/components/license/LicenseGate";
import Studio from "@/pages/Studio";
import LicensePage from "@/pages/LicensePage";
import AdminPage from "@/pages/Admin";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LicenseGate><Studio /></LicenseGate>} />
        <Route path="/license" element={<LicenseGate><LicensePage /></LicenseGate>} />
        <Route path="/admin/*" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors theme="dark" />
    </>
  );
}
