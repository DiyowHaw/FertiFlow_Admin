import "./AddUserButton.css";
import { PlusIcon } from "./Icons.jsx";

export default function AddUserButton({
  label = "Tambah pengguna",
  onClick,
  disabled = false,
  type = "button",
}) {
  return (
    <button
      type={type}
      className="ff-btn-add-user"
      onClick={onClick}
      disabled={disabled}
    >
      <PlusIcon />
      <span>{label}</span>
    </button>
  );
}
