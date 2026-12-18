import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { Button, KV } from "../ui.jsx";

export default function InstallGuideModal() {
  const modal = useModal();
  return (
    <Sheet title="Add to home screen" subtitle="Open VaultMax full screen, like an app.">
      <div className="kv-list">
        <KV label="Chrome on Android">Menu (⋮) → Install app</KV>
        <KV label="Safari on iPhone">Share → Add to Home Screen</KV>
      </div>
      <Button block onClick={modal.close}>Got it</Button>
    </Sheet>
  );
}
