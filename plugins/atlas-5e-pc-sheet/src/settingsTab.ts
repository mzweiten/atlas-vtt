import { App, PluginSettingTab, Setting } from 'obsidian';
import type AtlasPcSheetPlugin from '../main';

export class PcSheetSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: AtlasPcSheetPlugin) {
    super(app, plugin);
  }

  override getSettingDefinitions(): ReturnType<PluginSettingTab['getSettingDefinitions']> {
      return [];
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl).setName('Atlas VTT — 5e PC sheet').setHeading();

    const s = this.plugin.settings;
    const save = async (): Promise<void> => {
      await this.plugin.saveSettings();
    };

    new Setting(containerEl)
      .setName('PC notes folder')
      .setDesc('Default folder where newly created 5e PC sheet notes are saved.')
      .addText((t) =>
        t
          .setPlaceholder('PCs')
          .setValue(s.pcFolder)
          .onChange(async (v) => {
            s.pcFolder = v.trim() || 'PCs';
            await save();
          })
      );

    new Setting(containerEl)
      .setName('Homebrew spells folder')
      .setDesc('Markdown notes in this folder with frontmatter (name, level, school, classes, …) appear alongside SRD 5.1 spells.')
      .addText((t) =>
        t
          .setPlaceholder('5e/Spells')
          .setValue(s.homebrewSpellsFolder)
          .onChange(async (v) => {
            s.homebrewSpellsFolder = v.trim();
            await save();
          })
      );

    new Setting(containerEl)
      .setName('Homebrew feats folder')
      .setDesc('Markdown notes in this folder appear in the feat & feature picker.')
      .addText((t) =>
        t
          .setPlaceholder('5e/Feats')
          .setValue(s.homebrewFeatsFolder)
          .onChange(async (v) => {
            s.homebrewFeatsFolder = v.trim();
            await save();
          })
      );

    new Setting(containerEl)
      .setName('Homebrew features folder')
      .setDesc('Custom class, subclass, racial, or item features loaded from frontmatter.')
      .addText((t) =>
        t
          .setPlaceholder('5e/Features')
          .setValue(s.homebrewFeaturesFolder)
          .onChange(async (v) => {
            s.homebrewFeaturesFolder = v.trim();
            await save();
          })
      );

    new Setting(containerEl)
      .setName('Homebrew classes folder')
      .setDesc('Custom classes with frontmatter (name, hit_die, caster_kind).')
      .addText((t) =>
        t
          .setPlaceholder('5e/Classes')
          .setValue(s.homebrewClassesFolder)
          .onChange(async (v) => {
            s.homebrewClassesFolder = v.trim();
            await save();
          })
      );

    new Setting(containerEl)
      .setName('Roll dice through Atlas VTT when available')
      .setDesc('Sends ability, save, skill, and spell attack rolls to Atlas VTT’s public dice API.')
      .addToggle((toggle) =>
        toggle.setValue(s.useAtlasDiceWhenAvailable).onChange(async (v) => {
          s.useAtlasDiceWhenAvailable = v;
          await save();
        })
      );

    new Setting(containerEl)
      .setName('Auto-sync SRD class features on level change')
      .setDesc('Automatically adds/updates SRD 5.1 class features and uses when changing class levels, preserving custom feats and spent uses.')
      .addToggle((toggle) =>
        toggle.setValue(s.autoAddClassFeaturesOnLevelChange).onChange(async (v) => {
          s.autoAddClassFeaturesOnLevelChange = v;
          await save();
        })
      );
  }
}
