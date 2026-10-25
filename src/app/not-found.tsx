import Icon from "@/components/Icon";

export default function NotFound() {
  return (
    <main className="center">
      <div className="box">
        <div className="brand"><Icon n="cloud" size={32} /><span>KuhCloud</span></div>
        <h1>Halaman tidak ditemukan</h1>
        <p className="muted">URL yang kamu buka tidak tersedia atau sudah dipindahkan.</p>
      </div>
    </main>
  );
}
