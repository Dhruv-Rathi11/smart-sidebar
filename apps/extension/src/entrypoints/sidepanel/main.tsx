import { render } from 'preact';
import { SidebarRoot } from '../../components/SidebarRoot';

const root = document.getElementById('sidepanel-root');
if (root) {
  render(<SidebarRoot />, root);
}

