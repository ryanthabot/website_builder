import { render } from 'preact';
import { rolesAsStyle } from '../site/generator/styles';
import { resolveColourSet } from '../site/tokens/presets';
import { fontFaces, getTheme } from '../site/themes';
import '../site/parts/parts.css';
import '../site/themes/styles/base.css';
import '../site/themes/styles/sunlit.css';
import { App } from './app';

// The builder's own page is a Sunlit page, the kit's own look: the library's base, its theme and its shared parts,
// and the colour roles on <html> as a client site has them. The fonts come from the builder's own folder of them.
const theme = getTheme('sunlit')!;
const { roles } = resolveColourSet({ preset: 'teal-sun' }, theme.base);
const root = document.documentElement;
root.dataset.theme = theme.id;
root.setAttribute('style', rolesAsStyle(roles));
const faces = document.createElement('style');
faces.textContent = fontFaces(theme, '/fonts');
document.head.appendChild(faces);

// On the home page the designer takes the place of the picture of it (Task 3.9). On any other page there is no picture.
document.getElementById('designer-fallback')?.remove();

render(<App />, document.getElementById('app')!);
