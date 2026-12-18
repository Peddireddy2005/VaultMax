import { Landmark } from "lucide-react";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { Button, EmptyState } from "../ui.jsx";
import CreateAccountModal from "./CreateAccountModal.jsx";

/** Shown in place of a form when the form needs a cash/bank source and there aren't enough yet. */
export default function NoSourcePrompt({ title, message }) {
  const modal = useModal();
  return (
    <Sheet title={title}>
      <EmptyState
        icon={Landmark}
        title="Add a source first"
        action={<Button onClick={() => modal.open(<CreateAccountModal />)}>Add a source</Button>}
      >
        {message}
      </EmptyState>
    </Sheet>
  );
}
