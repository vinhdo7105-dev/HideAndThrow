#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "HTHUD.generated.h"

UCLASS()
class HIDEANDTHROW_API AHTHUD : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;

protected:
	void DrawCrosshairAndCharge(const class AHTCharacter* Char, float CenterX, float CenterY);
	void DrawHealthAndRocks(const class AHTCharacter* Char);
	void DrawScoreboard(const class AHTGameState* GS);
	void DrawKillFeed(const class AHTGameState* GS);
	void DrawMatchOverlay(const class AHTCharacter* Char, const class AHTGameState* GS, float CenterX, float CenterY);
};
