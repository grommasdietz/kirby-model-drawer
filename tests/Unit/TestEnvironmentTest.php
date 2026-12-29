<?php

declare(strict_types = 1);

namespace GrommasDietz\ModelDrawer\Tests\Unit;

use GrommasDietz\ModelDrawer\Tests\Support\TestEnvironment;
use GrommasDietz\ModelDrawer\Tests\TestCase;
use Kirby\Cms\App;
use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState(false)]
final class TestEnvironmentTest extends TestCase
{
    public function testBootstrapsPlaygroundSite(): void
    {
        $kirby = TestEnvironment::boot();

        $this->assertInstanceOf(App::class, $kirby);
        $this->assertSame('Kirby Playground', $kirby->site()->title()->value());
    }

    public function testAllowsConfigOverrides(): void
    {
        $kirby = TestEnvironment::boot([
            'options' => [
                'debug' => true,
            ],
        ]);

        $this->assertTrue($kirby->option('debug'));
    }
}
