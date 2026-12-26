import { CustomizeStudio } from '@/components/customize/CustomizeStudio';

export default function CustomizePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <main className="flex-1">
        <CustomizeStudio />
      </main>
    </div>
  );
}
