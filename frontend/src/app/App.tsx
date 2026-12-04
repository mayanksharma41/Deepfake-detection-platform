import { RouterProvider } from "react-router";
import { router } from "./routes";
import { CaseProvider } from "./context/CaseContext";
import { AuthProvider } from "./context/AuthContext";

export default function App() {
  return (
    <AuthProvider>
      <CaseProvider>
        <RouterProvider router={router} />
      </CaseProvider>
    </AuthProvider>
  );
}
