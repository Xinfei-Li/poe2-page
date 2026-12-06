import metadata from './navigation.json' with { type: 'json' };
import sites from './sites.json' with { type: 'json' };

export default { ...metadata, sites };
