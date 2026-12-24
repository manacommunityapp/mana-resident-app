import { useNavigate, useParams } from 'react-router';
import LiveStreamViewer from './LiveStreamViewer';

export default function EventLiveStreamPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  return <LiveStreamViewer owner={{ kind: 'event', id: Number(eventId) }} onBack={() => navigate('/events')} />;
}
