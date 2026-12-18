#include "Core/HTPlayerState.h"
#include "Character/HTCharacter.h"
#include "Net/UnrealNetwork.h"

AHTPlayerState::AHTPlayerState()
{
	NetUpdateFrequency = 30.0f;
}

void AHTPlayerState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);

	DOREPLIFETIME(AHTPlayerState, Eliminations);
	DOREPLIFETIME(AHTPlayerState, Deaths);
	DOREPLIFETIME(AHTPlayerState, AvatarPresetIndex);
}

void AHTPlayerState::AddElimination()
{
	if (HasAuthority())
	{
		++Eliminations;
		SetScore(static_cast<float>(Eliminations));
	}
}

void AHTPlayerState::AddDeath()
{
	if (HasAuthority())
	{
		++Deaths;
	}
}

void AHTPlayerState::ResetMatchStats()
{
	if (HasAuthority())
	{
		Eliminations = 0;
		Deaths = 0;
		SetScore(0.0f);
	}
}

void AHTPlayerState::SetAvatarPresetIndex(int32 NewPresetIndex)
{
	if (HasAuthority())
	{
		AvatarPresetIndex = FMath::Clamp(NewPresetIndex, 0, 3);
		OnRep_AvatarPresetIndex();
	}
}

void AHTPlayerState::OnRep_AvatarPresetIndex()
{
	if (APawn* MyPawn = GetPawn())
	{
		if (AHTCharacter* HTChar = Cast<AHTCharacter>(MyPawn))
		{
			HTChar->ApplyAvatarPreset(AvatarPresetIndex);
		}
	}
}

FLinearColor AHTPlayerState::GetShirtColorForPreset(int32 PresetIndex)
{
	switch (FMath::Abs(PresetIndex) % 4)
	{
	case 0:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("FF595E"))); // Coral
	case 1:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("1982C4"))); // Cobalt
	case 2:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("06D6A0"))); // Mint
	default: return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("FFCA3A"))); // Gold
	}
}

FLinearColor AHTPlayerState::GetAccentColorForPreset(int32 PresetIndex)
{
	switch (FMath::Abs(PresetIndex) % 4)
	{
	case 0:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("FFCA3A")));
	case 1:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("8AC926")));
	case 2:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("FFFFFF")));
	default: return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("FF595E")));
	}
}

FLinearColor AHTPlayerState::GetSkinColorForPreset(int32 PresetIndex)
{
	switch (FMath::Abs(PresetIndex) % 4)
	{
	case 0:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("FFD6B8")));
	case 1:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("F7C5A0")));
	case 2:  return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("E6B48F")));
	default: return FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("FFDCC4")));
	}
}
