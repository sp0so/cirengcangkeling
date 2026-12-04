import { BrandLoader } from './components/feedback/BrandLoader';

export default function RootLoading() {
  return (
    <div className="min-h-screen bg-[#FAF5FA] flex items-center justify-center">
      <BrandLoader
        variant="page"
        label="Memuat halaman Cireng Cangkeling..."
        sublabel="Menyiapkan data dan komponen antarmuka"
      />
    </div>
  );
}
