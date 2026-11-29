import { createContext } from "react";

// Standalone editors have no sidebar, so their profile remains available.
export const SidebarVisibilityContext = createContext(false);
