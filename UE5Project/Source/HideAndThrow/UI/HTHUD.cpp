#include "UI/HTHUD.h"
#include "HideAndThrow.h"
#include "Character/HTCharacter.h"
#include "Core/HTGameState.h"
#include "Core/HTPlayerState.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"

void AHTHUD::DrawHUD()
{
	Super::DrawHUD();

	if (!Canvas)
	{
		return;
	}

	const float CenterX = Canvas->ClipX * 0.5f;
	const float CenterY = Canvas->ClipY * 0.5f;

	const AHTCharacter* Char = Cast<AHTCharacter>(GetOwningPawn());
	const AHTGameState* GS = GetWorld() ? GetWorld()->GetGameState<AHTGameState>() : nullptr;

	if (Char)
	{
		DrawCrosshairAndCharge(Char, CenterX, CenterY);
		DrawHealthAndRocks(Char);
	}

	if (GS)
	{
		DrawScoreboard(GS);
		DrawKillFeed(GS);
	}

	DrawMatchOverlay(Char, GS, CenterX, CenterY);

	// Compact controls hint at bottom-center
	const FString Hint = TEXT("WASD: Move  |  C/Ctrl: Crouch  |  Q/E: Peek  |  V: Swap Shoulder  |  Hold LMB: Charge & Throw  |  RMB: Cancel");
	DrawText(Hint, FLinearColor(0.95f, 0.96f, 0.98f, 0.85f), CenterX - 360.0f, Canvas->ClipY - 32.0f, GEngine->GetSmallFont(), 1.0f);
}

void AHTHUD::DrawCrosshairAndCharge(const AHTCharacter* Char, float CenterX, float CenterY)
{
	if (Char->IsEliminated())
	{
		return;
	}

	const float Charge = Char->GetThrowChargeAlpha();
	const bool bFullCharge = (Charge >= HTConstants::FullChargeThreshold);

	FLinearColor ReticleColor = FLinearColor::White;
	if (Char->IsAimingAtEnemy())
	{
		ReticleColor = FLinearColor(0.94f, 0.28f, 0.44f, 1.0f);
	}
	else if (bFullCharge)
	{
		ReticleColor = FLinearColor(1.0f, 0.62f, 0.11f, 1.0f);
	}

	const float Gap = FMath::Lerp(7.0f, 3.0f, Charge);
	const float ArmLen = 8.0f;
	DrawLine(CenterX - Gap - ArmLen, CenterY, CenterX - Gap, CenterY, ReticleColor, 2.2f);
	DrawLine(CenterX + Gap, CenterY, CenterX + Gap + ArmLen, CenterY, ReticleColor, 2.2f);
	DrawLine(CenterX, CenterY - Gap - ArmLen, CenterX, CenterY - Gap, ReticleColor, 2.2f);
	DrawLine(CenterX, CenterY + Gap, CenterX, CenterY + Gap + ArmLen, ReticleColor, 2.2f);

	// Charge bar right beneath crosshair
	if (Char->IsChargingThrow() || Charge > 0.02f)
	{
		const float BarW = 90.0f;
		const float BarH = 8.0f;
		const float BarX = CenterX - BarW * 0.5f;
		const float BarY = CenterY + 26.0f;

		DrawRect(FLinearColor(0.08f, 0.10f, 0.15f, 0.72f), BarX - 2.0f, BarY - 2.0f, BarW + 4.0f, BarH + 4.0f);
		DrawRect(bFullCharge ? FLinearColor(1.0f, 0.62f, 0.11f, 1.0f) : FLinearColor(0.24f, 0.85f, 0.96f, 1.0f), BarX, BarY, BarW * Charge, BarH);
	}

	// Hitmarker flash
	const float HitAlpha = Char->GetRecentHitMarkerAlpha();
	if (HitAlpha > 0.01f)
	{
		const FLinearColor HMColor = Char->WasRecentHitHeadshot()
			? FLinearColor(1.0f, 0.80f, 0.22f, HitAlpha)
			: FLinearColor(1.0f, 0.35f, 0.37f, HitAlpha);
		const float D = 12.0f;
		DrawLine(CenterX - D, CenterY - D, CenterX - 5.0f, CenterY - 5.0f, HMColor, 2.6f);
		DrawLine(CenterX + D, CenterY - D, CenterX + 5.0f, CenterY - 5.0f, HMColor, 2.6f);
		DrawLine(CenterX - D, CenterY + D, CenterX - 5.0f, CenterY + 5.0f, HMColor, 2.6f);
		DrawLine(CenterX + D, CenterY + D, CenterX + 5.0f, CenterY + 5.0f, HMColor, 2.6f);
	}
}

void AHTHUD::DrawHealthAndRocks(const AHTCharacter* Char)
{
	const float BaseX = 32.0f;
	const float BaseY = Canvas->ClipY - 122.0f;

	DrawRect(FLinearColor(0.08f, 0.11f, 0.16f, 0.72f), BaseX - 12.0f, BaseY - 12.0f, 224.0f, 88.0f);

	DrawText(TEXT("HP"), FLinearColor::White, BaseX, BaseY, GEngine->GetSmallFont(), 1.15f);
	for (int32 i = 0; i < Char->GetMaxHealth(); ++i)
	{
		const bool bFilled = i < Char->GetHealth();
		const FLinearColor PipColor = bFilled ? FLinearColor(1.0f, 0.35f, 0.37f, 1.0f) : FLinearColor(0.3f, 0.34f, 0.42f, 0.5f);
		DrawRect(PipColor, BaseX + 56.0f + i * 44.0f, BaseY + 2.0f, 36.0f, 18.0f);
	}

	DrawText(TEXT("ROCKS"), FLinearColor::White, BaseX, BaseY + 36.0f, GEngine->GetSmallFont(), 1.15f);
	for (int32 i = 0; i < Char->GetMaxRocks(); ++i)
	{
		const bool bHasRock = i < Char->GetCurrentRocks();
		const FLinearColor RockCol = bHasRock ? FLinearColor(1.0f, 0.82f, 0.40f, 1.0f) : FLinearColor(0.3f, 0.34f, 0.42f, 0.5f);
		DrawRect(RockCol, BaseX + 56.0f + i * 44.0f, BaseY + 38.0f, 36.0f, 18.0f);
	}
}

void AHTHUD::DrawScoreboard(const AHTGameState* GS)
{
	TArray<AHTPlayerState*> Players;
	for (APlayerState* PS : GS->PlayerArray)
	{
		if (AHTPlayerState* HTPS = Cast<AHTPlayerState>(PS))
		{
			Players.Add(HTPS);
		}
	}

	Players.Sort([](const AHTPlayerState& A, const AHTPlayerState& B)
	{
		return A.GetEliminations() > B.GetEliminations();
	});

	const float BoxW = 240.0f;
	const float BoxX = Canvas->ClipX - BoxW - 24.0f;
	const float BoxY = 24.0f;
	const float BoxH = 38.0f + Players.Num() * 28.0f;

	DrawRect(FLinearColor(0.08f, 0.11f, 0.16f, 0.72f), BoxX, BoxY, BoxW, BoxH);
	DrawText(FString::Printf(TEXT("FFA  |  FIRST TO %d"), GS->TargetScore), FLinearColor(1.0f, 0.82f, 0.40f, 1.0f), BoxX + 14.0f, BoxY + 10.0f, GEngine->GetSmallFont(), 1.05f);

	for (int32 i = 0; i < Players.Num(); ++i)
	{
		const AHTPlayerState* PS = Players[i];
		const float RowY = BoxY + 38.0f + i * 26.0f;
		const FLinearColor Swatch = AHTPlayerState::GetShirtColorForPreset(PS->GetAvatarPresetIndex());
		DrawRect(Swatch, BoxX + 14.0f, RowY + 3.0f, 12.0f, 12.0f);

		const FString RowText = FString::Printf(TEXT("%s"), *PS->GetPlayerName());
		DrawText(RowText, FLinearColor::White, BoxX + 34.0f, RowY, GEngine->GetSmallFont(), 1.0f);

		const FString ScoreText = FString::Printf(TEXT("%d"), PS->GetEliminations());
		DrawText(ScoreText, FLinearColor(1.0f, 0.85f, 0.4f, 1.0f), BoxX + BoxW - 34.0f, RowY, GEngine->GetSmallFont(), 1.1f);
	}
}

void AHTHUD::DrawKillFeed(const AHTGameState* GS)
{
	const float StartX = 24.0f;
	const float StartY = 24.0f;

	for (int32 i = 0; i < GS->KillFeed.Num(); ++i)
	{
		const FHTKillFeedEntry& Entry = GS->KillFeed[i];
		FString Badge;
		if (Entry.bHeadshot) { Badge += TEXT(" [HEADSHOT]"); }
		if (Entry.bFullCharge) { Badge += TEXT(" [POWER]"); }

		const FString Line = FString::Printf(TEXT("%s  ->  %s%s"), *Entry.KillerName, *Entry.VictimName, *Badge);
		const float Y = StartY + i * 24.0f;
		DrawRect(FLinearColor(0.08f, 0.11f, 0.16f, 0.62f), StartX - 6.0f, Y - 2.0f, 340.0f, 22.0f);
		DrawText(Line, Entry.bHeadshot ? FLinearColor(1.0f, 0.80f, 0.25f, 1.0f) : FLinearColor::White, StartX, Y, GEngine->GetSmallFont(), 1.0f);
	}
}

void AHTHUD::DrawMatchOverlay(const AHTCharacter* Char, const AHTGameState* GS, float CenterX, float CenterY)
{
	if (GS && GS->bMatchEnded)
	{
		DrawRect(FLinearColor(0.05f, 0.08f, 0.13f, 0.78f), CenterX - 240.0f, CenterY - 70.0f, 480.0f, 140.0f);
		DrawText(FString::Printf(TEXT("%s WINS!"), *GS->WinnerName.ToUpper()), FLinearColor(1.0f, 0.80f, 0.23f, 1.0f), CenterX - 130.0f, CenterY - 38.0f, GEngine->GetLargeFont(), 1.6f);
		DrawText(TEXT("New round starting soon... (or press R)"), FLinearColor::White, CenterX - 150.0f, CenterY + 18.0f, GEngine->GetSmallFont(), 1.15f);
		return;
	}

	if (Char && Char->IsEliminated())
	{
		DrawRect(FLinearColor(0.08f, 0.06f, 0.10f, 0.70f), CenterX - 170.0f, CenterY - 36.0f, 340.0f, 72.0f);
		DrawText(TEXT("KNOCKED OUT! Respawning..."), FLinearColor(1.0f, 0.42f, 0.44f, 1.0f), CenterX - 130.0f, CenterY - 12.0f, GEngine->GetMediumFont(), 1.25f);
	}
}
