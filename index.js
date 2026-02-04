#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import semver from 'semver';
import { execSync } from 'child_process';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import fetch from 'node-fetch';

const program = new Command();

const CLAWHUB_API = 'https://clawhub.com/api';
const SKILL_PATHS = [
  '/opt/homebrew/lib/node_modules/openclaw/skills',
  process.env.HOME + '/.openclaw/workspace/skills'
];

// Get all installed skills
function getInstalledSkills() {
  const skills = [];
  
  for (const basePath of SKILL_PATHS) {
    if (!existsSync(basePath)) continue;
    
    const dirs = readdirSync(basePath, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);
    
    for (const name of dirs) {
      const skillPath = join(basePath, name);
      const pkgPath = join(skillPath, 'package.json');
      const skillMdPath = join(skillPath, 'SKILL.md');
      
      if (!existsSync(skillMdPath)) continue;
      
      let version = 'unknown';
      let hasPackageJson = false;
      
      if (existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
          version = pkg.version || 'unknown';
          hasPackageJson = true;
        } catch (e) {
          // Skip invalid package.json
        }
      }
      
      skills.push({
        name,
        path: skillPath,
        version,
        hasPackageJson,
        location: basePath.includes('workspace') ? 'workspace' : 'global'
      });
    }
  }
  
  return skills;
}

// Check ClawHub for updates
async function checkClawHubUpdates(skillName) {
  try {
    const response = await fetch(`${CLAWHUB_API}/skills/${skillName}`);
    if (!response.ok) return null;
    
    const data = await response.json();
    return {
      latestVersion: data.version,
      description: data.description,
      author: data.author,
      downloads: data.downloads,
      updatedAt: data.updatedAt
    };
  } catch (e) {
    return null;
  }
}

// Health check a skill
function healthCheck(skill) {
  const issues = [];
  
  // Check SKILL.md exists
  if (!existsSync(join(skill.path, 'SKILL.md'))) {
    issues.push('Missing SKILL.md');
  }
  
  // Check package.json if it should exist
  if (skill.hasPackageJson) {
    const pkgPath = join(skill.path, 'package.json');
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      
      // Check for node_modules if there are dependencies
      if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
        if (!existsSync(join(skill.path, 'node_modules'))) {
          issues.push('Missing node_modules (run npm install)');
        }
      }
    } catch (e) {
      issues.push('Invalid package.json');
    }
  }
  
  return issues;
}

// Commands

program
  .name('skill-updater')
  .description('Batch update and health check for OpenClaw skills')
  .version('1.0.0');

program
  .command('check')
  .description('Check all skills for updates')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    const spinner = ora('Scanning installed skills...').start();
    const skills = getInstalledSkills();
    spinner.succeed(`Found ${skills.length} skills`);
    
    const results = [];
    
    for (const skill of skills) {
      const spinner2 = ora(`Checking ${skill.name}...`).start();
      
      const hubData = await checkClawHubUpdates(skill.name);
      const hasUpdate = hubData && skill.version !== 'unknown' && 
                       semver.valid(skill.version) && 
                       semver.valid(hubData.latestVersion) &&
                       semver.gt(hubData.latestVersion, skill.version);
      
      results.push({
        ...skill,
        hubData,
        hasUpdate
      });
      
      spinner2.stop();
    }
    
    if (options.json) {
      console.log(JSON.stringify(results, null, 2));
      return;
    }
    
    // Display results
    console.log('\n' + chalk.bold('Installed Skills:') + '\n');
    
    const updatable = results.filter(r => r.hasUpdate);
    const upToDate = results.filter(r => !r.hasUpdate && r.hubData);
    const local = results.filter(r => !r.hubData);
    
    if (updatable.length > 0) {
      console.log(chalk.yellow.bold(`📦 Updates Available (${updatable.length}):`));
      for (const skill of updatable) {
        console.log(`  ${chalk.cyan(skill.name)} ${chalk.dim(skill.version)} → ${chalk.green(skill.hubData.latestVersion)}`);
      }
      console.log('');
    }
    
    if (upToDate.length > 0) {
      console.log(chalk.green.bold(`✓ Up to Date (${upToDate.length}):`));
      for (const skill of upToDate) {
        console.log(`  ${chalk.gray(skill.name)} ${chalk.dim(skill.version)}`);
      }
      console.log('');
    }
    
    if (local.length > 0) {
      console.log(chalk.dim.bold(`🏠 Local Only (${local.length}):`));
      for (const skill of local) {
        console.log(`  ${chalk.gray(skill.name)} ${chalk.dim(skill.version)} ${chalk.dim('(not on ClawHub)')}`);
      }
      console.log('');
    }
    
    if (updatable.length > 0) {
      console.log(chalk.dim(`Run ${chalk.white('skill-updater update --all')} to update all skills\n`));
    }
  });

program
  .command('health')
  .description('Run health check on all skills')
  .action(() => {
    const skills = getInstalledSkills();
    console.log(chalk.bold(`\n🏥 Health Check (${skills.length} skills)\n`));
    
    let totalIssues = 0;
    
    for (const skill of skills) {
      const issues = healthCheck(skill);
      
      if (issues.length === 0) {
        console.log(`${chalk.green('✓')} ${skill.name} ${chalk.dim('(' + skill.location + ')')}`);
      } else {
        console.log(`${chalk.red('✗')} ${skill.name} ${chalk.dim('(' + skill.location + ')')}`);
        issues.forEach(issue => {
          console.log(`  ${chalk.yellow('⚠')} ${issue}`);
        });
        totalIssues += issues.length;
      }
    }
    
    console.log('');
    if (totalIssues === 0) {
      console.log(chalk.green.bold('All skills healthy! 💪\n'));
    } else {
      console.log(chalk.yellow(`Found ${totalIssues} issue(s)\n`));
    }
  });

program
  .command('update')
  .description('Update skills')
  .argument('[skill]', 'Skill name to update (omit for interactive)')
  .option('--all', 'Update all skills with available updates')
  .option('--dry-run', 'Show what would be updated without updating')
  .action(async (skillName, options) => {
    if (!skillName && !options.all) {
      console.log(chalk.yellow('Usage: skill-updater update <skill> or skill-updater update --all'));
      return;
    }
    
    const spinner = ora('Checking for updates...').start();
    const skills = getInstalledSkills();
    const results = [];
    
    for (const skill of skills) {
      const hubData = await checkClawHubUpdates(skill.name);
      const hasUpdate = hubData && skill.version !== 'unknown' && 
                       semver.valid(skill.version) && 
                       semver.valid(hubData.latestVersion) &&
                       semver.gt(hubData.latestVersion, skill.version);
      
      if (hasUpdate) {
        results.push({ ...skill, hubData });
      }
    }
    
    spinner.stop();
    
    if (results.length === 0) {
      console.log(chalk.green('All skills are up to date! ✓\n'));
      return;
    }
    
    const toUpdate = options.all 
      ? results 
      : results.filter(s => s.name === skillName);
    
    if (toUpdate.length === 0) {
      console.log(chalk.yellow(`No updates available for ${skillName}\n`));
      return;
    }
    
    console.log(chalk.bold(`\nUpdating ${toUpdate.length} skill(s):\n`));
    
    for (const skill of toUpdate) {
      console.log(`  ${chalk.cyan(skill.name)} ${chalk.dim(skill.version)} → ${chalk.green(skill.hubData.latestVersion)}`);
    }
    
    if (options.dryRun) {
      console.log(chalk.dim('\n(Dry run - no changes made)\n'));
      return;
    }
    
    console.log('');
    
    for (const skill of toUpdate) {
      const spinner2 = ora(`Updating ${skill.name}...`).start();
      
      try {
        // Use clawhub CLI to update
        execSync(`clawhub install ${skill.name} --force`, { 
          stdio: 'pipe',
          cwd: process.env.HOME 
        });
        spinner2.succeed(`Updated ${skill.name} to ${skill.hubData.latestVersion}`);
      } catch (e) {
        spinner2.fail(`Failed to update ${skill.name}: ${e.message}`);
      }
    }
    
    console.log(chalk.green('\n✓ Update complete\n'));
  });

program
  .command('list')
  .description('List all installed skills')
  .option('--location <type>', 'Filter by location (global/workspace)')
  .action((options) => {
    const skills = getInstalledSkills();
    const filtered = options.location 
      ? skills.filter(s => s.location === options.location)
      : skills;
    
    console.log(chalk.bold(`\nInstalled Skills (${filtered.length}):\n`));
    
    const byLocation = {};
    for (const skill of filtered) {
      if (!byLocation[skill.location]) byLocation[skill.location] = [];
      byLocation[skill.location].push(skill);
    }
    
    for (const [location, locationSkills] of Object.entries(byLocation)) {
      console.log(chalk.dim.bold(`${location} (${locationSkills.length}):`));
      for (const skill of locationSkills) {
        const versionStr = skill.version !== 'unknown' ? chalk.dim(`v${skill.version}`) : chalk.dim('(no version)');
        console.log(`  ${skill.name} ${versionStr}`);
      }
      console.log('');
    }
  });

program.parse();
