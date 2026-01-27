/**
 * GET/PUT /api/ai/prompts
 * Prompt Management API - View and manage AI agent prompts
 */

import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const PROMPTS_DIR = path.join(process.cwd(), 'prompts');

interface PromptMetadata {
  id: string;
  name: string;
  filename: string;
  description: string;
  owner: string;
  requiresApproval: boolean;
  version: string;
  lastModified: string;
  sizeBytes: number;
  contentHash: string;
}

interface PromptDetail extends PromptMetadata {
  content: string;
}

/**
 * Parse metadata from prompt markdown frontmatter
 */
function parsePromptMetadata(content: string, filename: string): Partial<PromptMetadata> {
  const metadata: Partial<PromptMetadata> = {
    name: filename.replace('.md', '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    description: '',
    owner: 'System',
    requiresApproval: true,
    version: '1.0.0',
  };

  const lines = content.split('\n');

  for (const line of lines) {
    if (line.startsWith('# ')) {
      metadata.name = line.slice(2).trim();
    } else if (line.includes('**Version:**')) {
      metadata.version = line.split('**Version:**')[1].trim();
    } else if (line.includes('**Owner:**')) {
      metadata.owner = line.split('**Owner:**')[1].trim();
    } else if (line.includes('**Requires Approval:**')) {
      const val = line.split('**Requires Approval:**')[1].trim().toLowerCase();
      metadata.requiresApproval = val.includes('yes');
    } else if (line.startsWith('## Purpose')) {
      // Next non-empty line after Purpose is description
      continue;
    } else if (
      !metadata.description &&
      line.trim() &&
      !line.startsWith('#') &&
      !line.startsWith('**') &&
      !line.startsWith('>')
    ) {
      metadata.description = line.trim().slice(0, 200);
    }
  }

  return metadata;
}

/**
 * GET /api/ai/prompts - List all prompts
 * GET /api/ai/prompts?id=<prompt_id> - Get single prompt
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const promptId = searchParams.get('id');

    // Ensure prompts directory exists
    if (!fs.existsSync(PROMPTS_DIR)) {
      fs.mkdirSync(PROMPTS_DIR, { recursive: true });
    }

    // Get single prompt
    if (promptId) {
      const filepath = path.join(PROMPTS_DIR, `${promptId}.md`);

      if (!fs.existsSync(filepath)) {
        return NextResponse.json(
          { error: `Prompt '${promptId}' not found` },
          { status: 404 }
        );
      }

      const content = fs.readFileSync(filepath, 'utf-8');
      const stat = fs.statSync(filepath);
      const metadata = parsePromptMetadata(content, path.basename(filepath));

      const detail: PromptDetail = {
        id: promptId,
        name: metadata.name || promptId,
        filename: `${promptId}.md`,
        description: metadata.description || '',
        owner: metadata.owner || 'System',
        requiresApproval: metadata.requiresApproval ?? true,
        version: metadata.version || '1.0.0',
        lastModified: stat.mtime.toISOString(),
        sizeBytes: stat.size,
        contentHash: crypto.createHash('md5').update(content).digest('hex').slice(0, 8),
        content,
      };

      return NextResponse.json({ success: true, prompt: detail });
    }

    // List all prompts
    const files = fs.readdirSync(PROMPTS_DIR).filter((f) => f.endsWith('.md'));
    const prompts: PromptMetadata[] = [];

    for (const file of files) {
      try {
        const filepath = path.join(PROMPTS_DIR, file);
        const content = fs.readFileSync(filepath, 'utf-8');
        const stat = fs.statSync(filepath);
        const metadata = parsePromptMetadata(content, file);

        prompts.push({
          id: file.replace('.md', ''),
          name: metadata.name || file.replace('.md', ''),
          filename: file,
          description: metadata.description || '',
          owner: metadata.owner || 'System',
          requiresApproval: metadata.requiresApproval ?? true,
          version: metadata.version || '1.0.0',
          lastModified: stat.mtime.toISOString(),
          sizeBytes: stat.size,
          contentHash: crypto.createHash('md5').update(content).digest('hex').slice(0, 8),
        });
      } catch (err) {
        console.error(`Error reading prompt ${file}:`, err);
      }
    }

    // Sort by name
    prompts.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({ success: true, prompts });
  } catch (err) {
    console.error('Error in prompts GET:', err);
    return NextResponse.json(
      { error: 'Failed to get prompts', details: String(err) },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/ai/prompts - Update a prompt
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, content, changeReason, approvedBy } = body;

    if (!id) {
      return NextResponse.json({ error: 'Prompt id is required' }, { status: 400 });
    }

    if (!content) {
      return NextResponse.json({ error: 'Content is required' }, { status: 400 });
    }

    if (!changeReason) {
      return NextResponse.json({ error: 'changeReason is required for audit' }, { status: 400 });
    }

    const filepath = path.join(PROMPTS_DIR, `${id}.md`);

    if (!fs.existsSync(filepath)) {
      return NextResponse.json({ error: `Prompt '${id}' not found` }, { status: 404 });
    }

    // Check if approval is required
    const currentContent = fs.readFileSync(filepath, 'utf-8');
    const metadata = parsePromptMetadata(currentContent, `${id}.md`);

    if (metadata.requiresApproval && !approvedBy) {
      return NextResponse.json(
        { error: 'This prompt requires approval. Please provide approvedBy field.' },
        { status: 400 }
      );
    }

    // Write new content
    fs.writeFileSync(filepath, content, 'utf-8');

    // Log the change (in production, would go to database)
    console.log(`[Prompt Update] ${id} updated by ${approvedBy || 'system'}: ${changeReason}`);

    // Return updated prompt
    const stat = fs.statSync(filepath);
    const newMetadata = parsePromptMetadata(content, `${id}.md`);

    return NextResponse.json({
      success: true,
      prompt: {
        id,
        name: newMetadata.name || id,
        filename: `${id}.md`,
        description: newMetadata.description || '',
        owner: newMetadata.owner || 'System',
        requiresApproval: newMetadata.requiresApproval ?? true,
        version: newMetadata.version || '1.0.0',
        lastModified: stat.mtime.toISOString(),
        sizeBytes: stat.size,
        contentHash: crypto.createHash('md5').update(content).digest('hex').slice(0, 8),
        content,
      },
      changeLogged: true,
    });
  } catch (err) {
    console.error('Error in prompts PUT:', err);
    return NextResponse.json(
      { error: 'Failed to update prompt', details: String(err) },
      { status: 500 }
    );
  }
}
