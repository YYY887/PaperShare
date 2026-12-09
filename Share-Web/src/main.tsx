import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.tsx";
import { Provider } from "./provider.tsx";
import { AuthProvider } from "./contexts/AuthContext.tsx";
import { ConfirmDialogHost } from "./components/confirm-dialog.tsx";
import "@/styles/globals.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Provider>
        <AuthProvider>
          <App />
          <ConfirmDialogHost />
        </AuthProvider>
      </Provider>
    </BrowserRouter>
  </React.StrictMode>,
);
