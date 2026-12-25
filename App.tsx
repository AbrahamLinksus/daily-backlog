import { getContainer } from './src/app/container';
import { Root } from './src/ui/Root';

export default function App() {
  return <Root open={getContainer} />;
}
