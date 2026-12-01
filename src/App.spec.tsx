import type { ReactNode } from "react";
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { useCssTheme } from "@microsoft/fabric-visuals";
import App from "@/App";
import { ThemeContext } from "@/hooks/theme.context";

function ThemeWrapper({ children }: { children: ReactNode }) {
    const theme = useCssTheme();
    return <ThemeContext.Provider value={{ isDark: false, toggleTheme: () => {}, theme }}>{children}</ThemeContext.Provider>;
}

describe("App", () => {
    it("renders without throwing", () => {
        expect(() => render(<App />, { wrapper: ThemeWrapper })).not.toThrow();
    });

    it("mounts content into the document", () => {
        render(<App />, { wrapper: ThemeWrapper });
        expect(document.body).not.toBeEmptyDOMElement();
    });
});
