import { ArrowLeftRight, HandCoins, Handshake, Receipt } from "lucide-react";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import AddFundsModal from "./AddFundsModal.jsx";
import BorrowLendModal from "./BorrowLendModal.jsx";
import TransactionModal from "./TransactionModal.jsx";
import TransferModal from "./TransferModal.jsx";

export default function QuickActionsModal() {
  const modal = useModal();
  const tiles = [
    { icon: Receipt, color: "#d63a41", title: "Spend or earn", text: "Record an expense or income", el: <TransactionModal /> },
    { icon: HandCoins, color: "#0a8a5e", title: "Add money", text: "Top up a bank account or cash", el: <AddFundsModal /> },
    { icon: ArrowLeftRight, color: "#6d3fd4", title: "Transfer", text: "Between sources, or ATM cash", el: <TransferModal /> },
    { icon: Handshake, color: "#2b4bff", title: "Lend or borrow", text: "Track money with a friend", el: <BorrowLendModal /> }
  ];
  return (
    <Sheet title="What do you want to record?">
      <div className="quick-grid">
        {tiles.map((t) => (
          <button key={t.title} type="button" className="quick-tile" style={{ "--tile": t.color }} onClick={() => modal.open(t.el)}>
            <span className="cat-icon" style={{ "--cat": t.color, width: 40, height: 40, borderRadius: 12 }}><t.icon size={20} /></span>
            <strong>{t.title}</strong>
            <span>{t.text}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
