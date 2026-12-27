import { createRoot } from "react-dom/client";
import App from "./App";

// Entry point of the settings page (index_m.html)
const container = document.getElementById("root");
if (container) {
    createRoot(container).render(<App adapterName="yahka" />);
}
