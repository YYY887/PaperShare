import { useNavigate, useHref } from "react-router-dom";
import { RouterProvider } from "@heroui/react/rac";
import { ToastProvider } from "@heroui/react/toast";

declare module "react-aria-components" {
  interface RouterConfig {
    routerOptions: { replace?: boolean };
  }
}

export function Provider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();

  return (
    <RouterProvider navigate={navigate} useHref={useHref}>
      {children}
      <ToastProvider placement="top end" />
    </RouterProvider>
  );
}
