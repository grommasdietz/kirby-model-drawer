<?php

declare(strict_types = 1);

namespace GrommasDietz\ModelDrawer\Tests\Unit;

use PHPUnit\Framework\TestCase;

/**
 * Every language in `translations/` ships the keys and placeholders of
 * English, without empty strings.
 */
final class TranslationContractTest extends TestCase
{
    public function testLanguagesShareKeysAndPlaceholdersWithEnglish(): void
    {
        $files = glob(dirname(__DIR__, 2) . '/translations/*.php') ?: [];

        if ($files === []) {
            // A plugin without translations has nothing to compare.
            $this->addToAssertionCount(1);

            return;
        }

        $languages = [];

        foreach ($files as $file) {
            /** @var array<string, string> $translations */
            $translations = require $file;
            $languages[basename($file, '.php')] = $translations;
        }

        self::assertArrayHasKey('en', $languages, 'English is the reference language.');

        $keys = array_keys($languages['en']);
        sort($keys);

        foreach ($languages as $language => $translations) {
            $actual = array_keys($translations);
            sort($actual);

            self::assertSame($keys, $actual, $language . ' keys differ from English');

            foreach ($keys as $key) {
                self::assertNotSame('', trim($translations[$key]), $language . ' leaves ' . $key . ' empty');
                self::assertSame(
                    self::placeholders($languages['en'][$key]),
                    self::placeholders($translations[$key]),
                    $language . ' placeholders of ' . $key . ' differ from English',
                );
            }
        }
    }

    /** @return list<string> */
    private static function placeholders(string $value): array
    {
        preg_match_all('/\{\s*([A-Za-z0-9_.-]+)\s*\}/', $value, $matches);
        $placeholders = array_values(array_unique($matches[1]));
        sort($placeholders);

        return $placeholders;
    }
}
