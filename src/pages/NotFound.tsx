import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import { Empty } from '../components/ui/Bits';

export function NotFound() {
  return (
    <Empty icon={<MapPinOff />} title="Página não encontrada">
      <Link to="/" className="font-semibold text-accent">
        Voltar ao início
      </Link>
    </Empty>
  );
}
