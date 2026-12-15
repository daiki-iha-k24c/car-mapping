import { useMatch } from "react-router-dom";
import { APP_VERSION } from "../version";

export default function AppFooter() {
  // ホームは下部ナビを表示し、バージョンはメニュー内に表示する。
  if (useMatch("/")) return null;

  return (
    <footer
      style={{
        textAlign: "center",
        fontSize: 12,
        opacity: 0.6,
        padding: "16px 0 24px",
      }}
    >
      {APP_VERSION}
    </footer>
  );
}