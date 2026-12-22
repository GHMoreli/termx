const { join } = require('node:path');
const { existsSync, readdirSync, unlinkSync } = require('node:fs');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const localesDir = join(context.appOutDir, 'locales');
  if (existsSync(localesDir)) {
    const keep = new Set(['en-US.pak', 'pt-BR.pak']);
    let pruned = 0;
    for (const file of readdirSync(localesDir)) {
      if (file.endsWith('.pak') && !keep.has(file)) {
        unlinkSync(join(localesDir, file));
        pruned += 1;
      }
    }
    console.log(`afterPack: pruned ${pruned} unused locale .pak files`);
  }

  const exePath = join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const iconPath = join(context.packager.projectDir, 'resources', 'icon.ico');
  if (!existsSync(exePath) || !existsSync(iconPath)) return;

  try {
    const rceditMod = await import('rcedit');
    const rcedit = rceditMod.rcedit || rceditMod.default;
    if (typeof rcedit !== 'function') return;
    await rcedit(exePath, {
      icon: iconPath,
      'product-version': context.packager.appInfo.version,
      'file-version': context.packager.appInfo.version,
      'version-string': {
        CompanyName: 'TermX',
        FileDescription: 'TermX Remote Workstation',
        ProductName: 'TermX',
        InternalName: 'TermX',
        OriginalFilename: 'TermX.exe'
      }
    });
    console.log('afterPack: stamped icon and metadata onto', exePath);
  } catch (err) {
    console.warn('afterPack: rcedit skipped:', err instanceof Error ? err.message : String(err));
  }
};
